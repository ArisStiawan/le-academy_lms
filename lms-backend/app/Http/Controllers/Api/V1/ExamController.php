<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\Exam;
use App\Models\ExamAnswer;
use App\Models\ExamAttempt;
use App\Models\Notification;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Services\AuditLogger;
use App\Services\GamificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ExamController extends Controller
{
    public function __construct(
        private GamificationService $gamification,
    ) {}

    public function index(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        $isManager = $classroom->canManage($user);

        $exams = $classroom->exams()
            ->with('creator:id,name')
            ->withCount('questions')
            ->when(! $isManager, fn ($q) => $q->where('status', '!=', 'draft'))
            ->latest('id')
            ->get();

        if (! $isManager) {
            $attempts = ExamAttempt::whereIn('exam_id', $exams->pluck('id'))
                ->where('student_id', $user->id)
                ->latest('id')
                ->get()
                ->groupBy('exam_id');

            $exams->each(function ($exam) use ($attempts) {
                $exam->setAttribute('my_attempts', $attempts->get($exam->id, collect())->values());
            });
        }

        return response()->json([
            'message' => 'Daftar ujian berhasil diambil.',
            'data' => $exams,
        ]);
    }

    public function store(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat membuat ujian.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'start_at' => ['nullable', 'date'],
            'end_at' => ['nullable', 'date', 'after:start_at'],
            'duration_minutes' => ['sometimes', 'integer', 'min:1', 'max:600'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'passing_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'is_required' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'closed'])],
            'questions' => ['required', 'array', 'min:1'],
            'questions.*.question_text' => ['required', 'string'],
            'questions.*.question_type' => ['required', Rule::in(['multiple_choice', 'essay'])],
            'questions.*.score' => ['required', 'integer', 'min:1', 'max:1000'],
            'questions.*.options' => ['required_if:questions.*.question_type,multiple_choice', 'array', 'min:2'],
            'questions.*.options.*.option_text' => ['required', 'string'],
            'questions.*.options.*.is_correct' => ['required', 'boolean'],
        ]);

        $exam = DB::transaction(function () use ($validated, $classroom, $user) {
            $maxScore = collect($validated['questions'])->sum('score');

            $exam = Exam::create([
                'classroom_id' => $classroom->id,
                'created_by' => $user->id,
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'start_at' => $validated['start_at'] ?? null,
                'end_at' => $validated['end_at'] ?? null,
                'duration_minutes' => $validated['duration_minutes'] ?? 60,
                'max_attempts' => $validated['max_attempts'] ?? 1,
                'max_score' => $maxScore,
                'passing_score' => $validated['passing_score'] ?? null,
                'xp_reward' => $validated['xp_reward'] ?? 50,
                'is_required' => $validated['is_required'] ?? true,
                'status' => $validated['status'] ?? 'published',
            ]);

            foreach ($validated['questions'] as $index => $qData) {
                $question = $exam->questions()->create([
                    'question_text' => $qData['question_text'],
                    'question_type' => $qData['question_type'],
                    'score' => $qData['score'],
                    'sort_order' => $index + 1,
                ]);

                if ($qData['question_type'] === 'multiple_choice' && ! empty($qData['options'])) {
                    foreach ($qData['options'] as $opt) {
                        $question->options()->create([
                            'option_text' => $opt['option_text'],
                            'is_correct' => (bool) $opt['is_correct'],
                        ]);
                    }
                }
            }

            return $exam;
        });

        AuditLogger::log($user, 'exam.created', 'exam', $exam->id);

        $exam->load('questions.options');
        $exam->questions->each(fn ($q) => $q->options->each->makeVisible('is_correct'));

        return response()->json([
            'message' => 'Ujian berhasil dibuat.',
            'data' => $exam,
        ], 201);
    }

    public function show(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        $classroom = $exam->classroom;
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke ujian ini.');

        $isManager = $classroom->canManage($user);
        if (! $isManager && $exam->status === 'draft') {
            abort(404, 'Ujian belum dipublikasikan.');
        }

        if ($isManager) {
            $exam->load('questions.options', 'creator:id,name');
            $exam->questions->each(fn ($q) => $q->options->each->makeVisible('is_correct'));
        } else {
            $exam->load('creator:id,name')->loadCount('questions');
            $exam->setAttribute(
                'my_attempts',
                ExamAttempt::where('exam_id', $exam->id)
                    ->where('student_id', $user->id)
                    ->latest('id')
                    ->get()
            );
        }

        return response()->json([
            'message' => 'Detail ujian berhasil diambil.',
            'data' => $exam,
        ]);
    }

    public function update(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        abort_unless($exam->classroom->canManage($user), 403, 'Kamu tidak berhak mengubah ujian ini.');

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'start_at' => ['nullable', 'date'],
            'end_at' => ['nullable', 'date'],
            'duration_minutes' => ['sometimes', 'integer', 'min:1', 'max:600'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'passing_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'is_required' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'closed'])],
        ]);

        $exam->update($validated);
        AuditLogger::log($user, 'exam.updated', 'exam', $exam->id);

        return response()->json([
            'message' => 'Ujian berhasil diperbarui.',
            'data' => $exam->fresh(),
        ]);
    }

    public function destroy(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        abort_unless($exam->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus ujian ini.');

        $id = $exam->id;
        $exam->delete();
        AuditLogger::log($user, 'exam.deleted', 'exam', $id);

        return response()->json(['message' => 'Ujian berhasil dihapus.']);
    }

    public function startAttempt(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        $classroom = $exam->classroom;
        abort_unless($user->hasRole('siswa') && $classroom->hasActiveStudent($user), 403, 'Kamu tidak terdaftar di kelas ini.');
        abort_unless($exam->status === 'published', 422, 'Ujian tidak tersedia.');

        if ($exam->start_at && now()->lt($exam->start_at)) {
            return response()->json(['message' => 'Ujian belum dimulai.'], 422);
        }
        if ($exam->end_at && now()->gt($exam->end_at)) {
            return response()->json(['message' => 'Periode ujian telah berakhir.'], 422);
        }

        $inProgress = ExamAttempt::where('exam_id', $exam->id)
            ->where('student_id', $user->id)
            ->where('status', 'in_progress')
            ->first();

        if ($inProgress) {
            if (now()->lte($inProgress->expires_at)) {
                return response()->json([
                    'message' => 'Melanjutkan percobaan ujian.',
                    'data' => [
                        'attempt' => $inProgress->load('answers'),
                        'questions' => $exam->questions()->with('options')->get(),
                    ],
                ]);
            }

            $this->finalizeAttempt($inProgress);
        }

        $attemptCount = ExamAttempt::where('exam_id', $exam->id)
            ->where('student_id', $user->id)
            ->count();

        if ($attemptCount >= $exam->max_attempts) {
            return response()->json(['message' => 'Batas maksimal percobaan ujian telah tercapai.'], 422);
        }

        $startedAt = now();
        $expiresAt = $startedAt->copy()->addMinutes($exam->duration_minutes);
        if ($exam->end_at && $exam->end_at->lt($expiresAt)) {
            $expiresAt = $exam->end_at->copy();
        }

        $attempt = ExamAttempt::create([
            'exam_id' => $exam->id,
            'student_id' => $user->id,
            'started_at' => $startedAt,
            'expires_at' => $expiresAt,
            'status' => 'in_progress',
        ]);

        return response()->json([
            'message' => 'Ujian dimulai.',
            'data' => [
                'attempt' => $attempt,
                'questions' => $exam->questions()->with('options')->get(),
            ],
        ], 201);
    }

    public function attempts(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        $classroom = $exam->classroom;
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke ujian ini.');

        $query = ExamAttempt::with('student:id,name,email', 'answers.question')
            ->where('exam_id', $exam->id);

        if (! $classroom->canManage($user)) {
            $query->where('student_id', $user->id);
        }

        return response()->json([
            'message' => 'Daftar percobaan ujian berhasil diambil.',
            'data' => $query->latest('id')->paginate(30),
        ]);
    }

    public function autosaveAnswers(Request $request, ExamAttempt $attempt): JsonResponse
    {
        $user = $request->user();
        abort_unless((int) $attempt->student_id === (int) $user->id, 403, 'Bukan percobaan ujian milikmu.');
        abort_unless($attempt->status === 'in_progress', 422, 'Ujian sudah diselesaikan.');

        if (now()->gt($attempt->expires_at)) {
            $finalized = $this->finalizeAttempt($attempt);

            return response()->json([
                'message' => 'Waktu ujian telah habis; jawaban otomatis dikumpulkan.',
                'data' => $finalized,
            ], 422);
        }

        $validated = $request->validate([
            'answers' => ['required', 'array', 'min:1'],
            'answers.*.question_id' => ['required', 'integer'],
            'answers.*.selected_option_id' => ['nullable', 'integer'],
            'answers.*.answer_text' => ['nullable', 'string', 'max:20000'],
        ]);

        $validQuestionIds = $attempt->exam->questions()->pluck('id')->all();

        foreach ($validated['answers'] as $item) {
            if (! in_array((int) $item['question_id'], $validQuestionIds, true)) {
                continue;
            }

            ExamAnswer::updateOrCreate(
                ['attempt_id' => $attempt->id, 'question_id' => $item['question_id']],
                [
                    'selected_option_id' => $item['selected_option_id'] ?? null,
                    'answer_text' => $item['answer_text'] ?? null,
                    'status' => 'draft',
                ]
            );
        }

        return response()->json([
            'message' => 'Jawaban berhasil disimpan sementara.',
            'data' => $attempt->fresh()->load('answers'),
        ]);
    }

    public function submitAttempt(Request $request, ExamAttempt $attempt): JsonResponse
    {
        $user = $request->user();
        abort_unless((int) $attempt->student_id === (int) $user->id, 403, 'Bukan percobaan ujian milikmu.');

        if ($attempt->status !== 'in_progress') {
            return response()->json([
                'message' => 'Ujian sudah dikumpulkan sebelumnya.',
                'data' => $this->sanitizeAttemptForStudent($attempt->load('answers.question')),
            ]);
        }

        if ($request->has('answers')) {
            $validQuestionIds = $attempt->exam->questions()->pluck('id')->all();
            foreach ((array) $request->input('answers') as $item) {
                if (! isset($item['question_id']) || ! in_array((int) $item['question_id'], $validQuestionIds, true)) {
                    continue;
                }
                ExamAnswer::updateOrCreate(
                    ['attempt_id' => $attempt->id, 'question_id' => $item['question_id']],
                    [
                        'selected_option_id' => $item['selected_option_id'] ?? null,
                        'answer_text' => $item['answer_text'] ?? null,
                    ]
                );
            }
        }

        $finalized = $this->finalizeAttempt($attempt);

        AuditLogger::log($user, 'exam.submitted', 'exam_attempt', $attempt->id);

        return response()->json([
            'message' => $finalized->status === 'graded'
                ? 'Ujian selesai dan nilai telah keluar.'
                : 'Ujian dikumpulkan dan menunggu verifikasi nilai esai oleh Guru.',
            'data' => $this->sanitizeAttemptForStudent($finalized),
        ]);
    }

    public function result(Request $request, ExamAttempt $attempt): JsonResponse
    {
        $user = $request->user();
        $classroom = $attempt->exam->classroom;
        $isManager = $classroom->canManage($user);

        abort_unless(
            $isManager || (int) $attempt->student_id === (int) $user->id,
            403,
            'Kamu tidak memiliki akses ke hasil ujian ini.'
        );

        $attempt->load(['exam:id,classroom_id,title,max_score,passing_score', 'answers.question', 'answers.selectedOption']);

        if (! $isManager) {
            $attempt = $this->sanitizeAttemptForStudent($attempt);
        }

        return response()->json([
            'message' => 'Hasil ujian berhasil diambil.',
            'data' => $attempt,
        ]);
    }

    public function gradeAnswer(Request $request, ExamAnswer $answer): JsonResponse
    {
        $user = $request->user();
        $attempt = $answer->attempt;
        $exam = $attempt->exam;
        $classroom = $exam->classroom;

        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak menilai jawaban ujian ini.');
        abort_unless($answer->question->question_type === 'essay', 422, 'Hanya soal esai yang dinilai manual.');

        $validated = $request->validate([
            'score' => ['required', 'numeric', 'min:0', 'max:'.$answer->question->score],
            'feedback' => ['nullable', 'string', 'max:5000'],
            'grading_type' => ['sometimes', Rule::in(['manual', 'ai_assisted'])],
        ]);

        $attempt = DB::transaction(function () use ($answer, $attempt, $exam, $classroom, $validated) {
            $answer->update([
                'score' => $validated['score'],
                'feedback' => $validated['feedback'] ?? null,
                'grading_type' => $validated['grading_type'] ?? 'manual',
                'status' => 'published',
            ]);

            $pendingEssays = ExamAnswer::where('attempt_id', $attempt->id)
                ->whereHas('question', fn ($q) => $q->where('question_type', 'essay'))
                ->where('status', '!=', 'published')
                ->count();

            $totalScore = (float) ExamAnswer::where('attempt_id', $attempt->id)
                ->where('status', 'published')
                ->sum('score');

            if ($pendingEssays === 0) {
                $attempt->update([
                    'total_score' => $totalScore,
                    'status' => 'graded',
                ]);

                $this->maybeAwardExamXp($attempt, $exam, $classroom);

                Notification::create([
                    'user_id' => $attempt->student_id,
                    'title' => 'Nilai Ujian Dipublikasikan',
                    'message' => "Nilai ujian \"{$exam->title}\" telah keluar: {$totalScore}/{$exam->max_score}.",
                    'type' => 'grade',
                    'data' => ['exam_id' => $exam->id, 'attempt_id' => $attempt->id],
                ]);
            } else {
                $attempt->update(['total_score' => $totalScore]);
            }

            return $attempt->fresh()->load('answers.question');
        });

        AuditLogger::log($user, 'exam.answer_graded', 'exam_answer', $answer->id, [
            'score' => $validated['score'],
        ]);

        return response()->json([
            'message' => 'Nilai jawaban esai berhasil dikonfirmasi.',
            'data' => $attempt,
        ]);
    }

    private function finalizeAttempt(ExamAttempt $attempt): ExamAttempt
    {
        return DB::transaction(function () use ($attempt) {
            $exam = $attempt->exam()->with('questions.options', 'classroom')->first();
            $existingAnswers = $attempt->answers()->get()->keyBy('question_id');

            $hasEssay = false;
            $autoScoreTotal = 0.0;

            foreach ($exam->questions as $question) {
                /** @var ExamAnswer|null $answer */
                $answer = $existingAnswers->get($question->id);

                if ($question->question_type === 'multiple_choice') {
                    $selectedId = $answer?->selected_option_id;
                    $isCorrect = false;

                    if ($selectedId) {
                        $isCorrect = QuestionOption::where('id', $selectedId)
                            ->where('question_id', $question->id)
                            ->where('is_correct', true)
                            ->exists();
                    }

                    $score = $isCorrect ? (float) $question->score : 0.0;
                    $autoScoreTotal += $score;

                    ExamAnswer::updateOrCreate(
                        ['attempt_id' => $attempt->id, 'question_id' => $question->id],
                        [
                            'selected_option_id' => $selectedId,
                            'is_correct' => $isCorrect,
                            'score' => $score,
                            'grading_type' => 'auto',
                            'status' => 'published',
                        ]
                    );
                } else {
                    $hasEssay = true;
                    ExamAnswer::updateOrCreate(
                        ['attempt_id' => $attempt->id, 'question_id' => $question->id],
                        [
                            'answer_text' => $answer?->answer_text,
                            'grading_type' => 'manual',
                            'status' => 'draft',
                        ]
                    );
                }
            }

            $attempt->update([
                'submitted_at' => now(),
                'total_score' => $autoScoreTotal,
                'status' => $hasEssay ? 'pending_review' : 'graded',
            ]);

            if (! $hasEssay) {
                $this->maybeAwardExamXp($attempt, $exam, $exam->classroom);
            }

            return $attempt->fresh()->load('answers.question');
        });
    }

    private function maybeAwardExamXp(ExamAttempt $attempt, Exam $exam, Classroom $classroom): void
    {
        if ($exam->xp_reward <= 0) {
            return;
        }

        $passing = $exam->passing_score ?? $classroom->passing_score;
        $pct = ($attempt->total_score / max(1, $exam->max_score)) * 100;

        if ($pct >= $passing) {
            $this->gamification->awardXp(
                $attempt->student,
                $exam->xp_reward,
                'exam_passed',
                $exam->id,
                $classroom->id
            );
        }
    }

    private function sanitizeAttemptForStudent(ExamAttempt $attempt): ExamAttempt
    {
        $attempt->answers->each(function (ExamAnswer $ans) {
            $ans->makeHidden(['ai_suggested_score', 'ai_feedback']);
            if ($ans->status !== 'published') {
                $ans->score = null;
                $ans->feedback = null;
            }
        });

        return $attempt;
    }
}
