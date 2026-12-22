<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\ExamAttempt;
use App\Models\LearningProgress;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Pusat pemantauan siswa untuk guru: daftar semua siswa lintas kelas yang diajar
 * dan rincian per siswa (progres materi, tugas, ujian, sertifikat) untuk review.
 */
class TeacherController extends Controller
{
    /**
     * Semua kelas yang boleh dikelola guru (admin melihat semua).
     *
     * @return Collection<int, Classroom>
     */
    private function managedClassrooms(User $user): Collection
    {
        $query = Classroom::query()->select(['id', 'name', 'class_code', 'passing_score']);

        if (! $user->hasRole('admin')) {
            $query->whereHas('teachers', fn ($q) => $q->where('users.id', $user->id));
        }

        return $query->orderBy('id')->get();
    }

    /**
     * Daftar siswa lintas kelas yang diajar guru, dengan ringkasan progres.
     */
    public function students(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $user->hasAnyRole(['admin', 'guru']),
            403,
            'Hanya Guru atau Admin yang dapat melihat daftar siswa.'
        );

        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'classroom_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $classrooms = $this->managedClassrooms($user);
        $classroomIds = $classrooms->pluck('id')->map(fn ($id) => (int) $id)->all();

        // Filter kelas (harus termasuk kelas yang dikelola)
        $filterClassroomId = $validated['classroom_id'] ?? null;
        if ($filterClassroomId) {
            $filterClassroomId = (int) $filterClassroomId;
            abort_unless(in_array($filterClassroomId, $classroomIds, true), 403, 'Kelas ini bukan kelas yang Anda ajar.');
            $classroomIds = [$filterClassroomId];
        }

        $search = trim((string) ($validated['search'] ?? ''));

        $enrollmentsQuery = ClassEnrollment::query()
            ->select(['id', 'classroom_id', 'student_id', 'status', 'joined_at'])
            ->with('student:id,name,email,is_active')
            ->whereIn('classroom_id', $classroomIds)
            ->whereIn('status', ['active', 'completed'])
            ->when($search !== '', function ($q) use ($search) {
                $q->whereHas('student', function ($sq) use ($search) {
                    $sq->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            });

        $all = $enrollmentsQuery->get()->groupBy('student_id');

        $studentIds = $all->keys()->all();

        // Hitung jumlah materi per kelas (publik) untuk progres
        $materialsCountByClassroom = [];
        if (! empty($classroomIds)) {
            foreach ($classroomIds as $cid) {
                $materialsCountByClassroom[$cid] = Classroom::find($cid)?->materials()
                    ->where('is_published', true)
                    ->count() ?? 0;
            }
        }

        // Progres materi per enrollment (status completed)
        $completedByEnrollment = LearningProgress::query()
            ->select('enrollment_id')
            ->whereIn('enrollment_id', $all->flatten()->pluck('id')->all())
            ->where('status', 'completed')
            ->get()
            ->groupBy('enrollment_id')
            ->map(fn ($rows) => $rows->count());

        // Tugas & submission (seluruh siswa) — ambil per siswa untuk total dan status menunggu
        $assignmentsByClassroom = [];
        $assignmentIds = [];
        $classroomByAssignment = [];
        if (! empty($classroomIds)) {
            $assignments = \App\Models\Assignment::query()
                ->whereIn('classroom_id', $classroomIds)
                ->where('status', '!=', 'draft')
                ->get(['id', 'classroom_id']);
            foreach ($assignments as $a) {
                $assignmentsByClassroom[$a->classroom_id][] = $a->id;
                $assignmentIds[] = $a->id;
                $classroomByAssignment[$a->id] = $a->classroom_id;
            }
        }

        $submissionsByStudent = Submission::with(['grade', 'assignment:id,max_score'])
            ->whereIn('student_id', $studentIds)
            ->whereIn('assignment_id', $assignmentIds)
            ->get()
            ->groupBy('student_id');

        // Ujian & attempt
        $examsByClassroom = [];
        $examIds = [];
        $classroomByExam = [];
        if (! empty($classroomIds)) {
            $exams = \App\Models\Exam::query()
                ->whereIn('classroom_id', $classroomIds)
                ->where('status', '!=', 'draft')
                ->get(['id', 'classroom_id', 'max_score', 'passing_score']);
            foreach ($exams as $e) {
                $examsByClassroom[$e->classroom_id][] = $e->id;
                $examIds[] = $e->id;
                $classroomByExam[$e->id] = $e->classroom_id;
            }
        }

        $attemptsByStudent = ExamAttempt::query()
            ->whereIn('student_id', $studentIds)
            ->whereIn('exam_id', $examIds)
            ->get(['id', 'exam_id', 'student_id', 'total_score', 'status'])
            ->groupBy('student_id');

        $classroomsById = $classrooms->keyBy('id');

        // Susun baris per siswa (gabung semua enrollment-nya)
        $examsById = collect($exams ?? [])->keyBy('id');

        $rows = $all->map(function (Collection $enr, int $studentId) use (
            $classroomsById,
            $materialsCountByClassroom,
            $completedByEnrollment,
            $assignmentsByClassroom,
            $submissionsByStudent,
            $examsById,
            $attemptsByStudent
        ) {
            $student = $enr->first()->student;
            if (! $student) {
                return null;
            }

            $classroomNames = [];
            $totalMaterials = 0;
            $completedMaterials = 0;
            $totalAssignments = 0;

            foreach ($enr as $e) {
                $classroomNames[] = [
                    'id' => $e->classroom_id,
                    'name' => $classroomsById->get($e->classroom_id)?->name ?? '-',
                ];
                $totalMaterials += $materialsCountByClassroom[$e->classroom_id] ?? 0;
                $completedMaterials += $completedByEnrollment->get($e->id, 0);
                $totalAssignments += count($assignmentsByClassroom[$e->classroom_id] ?? []);
            }

            // Submission milik siswa
            $mySubs = $submissionsByStudent->get($studentId, collect());
            $submittedAssignments = $mySubs->count();

            // Rata-rata nilai (dari grade published)
            $scorePercents = collect();
            foreach ($mySubs as $sub) {
                $grade = $sub->grade;
                $assignment = $sub->assignment;
                if ($grade && $grade->status === 'published' && $grade->score !== null) {
                    $max = $assignment?->max_score ?? 100;
                    $scorePercents->push(($grade->score / max(1, $max)) * 100);
                }
            }

            $myAttempts = $attemptsByStudent->get($studentId, collect());
            foreach ($myAttempts as $att) {
                $exam = $examsById->get($att->exam_id);
                if ($att->status === 'graded' && $exam && $exam->max_score > 0) {
                    $scorePercents->push(($att->total_score / $exam->max_score) * 100);
                }
            }

            // Jumlah tugas menunggu penilaian: submission tanpa grade published
            $pendingGrades = $mySubs->filter(fn ($s) => ! ($s->grade && $s->grade->status === 'published'))->count()
                + $myAttempts->where('status', 'pending_review')->count();

            return [
                'student' => [
                    'id' => $student->id,
                    'name' => $student->name,
                    'email' => $student->email,
                    'is_active' => (bool) $student->is_active,
                ],
                'classrooms' => $classroomNames,
                'classrooms_count' => count($classroomNames),
                'joined_at' => $enr->sortBy('joined_at')->first()?->joined_at?->toISOString(),
                'summary' => [
                    'total_materials' => $totalMaterials,
                    'completed_materials' => $completedMaterials,
                    'material_progress_pct' => $totalMaterials > 0
                        ? (int) round(($completedMaterials / $totalMaterials) * 100)
                        : 0,
                    'total_assignments' => $totalAssignments,
                    'submitted_assignments' => $submittedAssignments,
                    'average_score' => $scorePercents->isNotEmpty()
                        ? round($scorePercents->avg(), 1)
                        : null,
                    'pending_reviews' => $pendingGrades,
                ],
            ];
        })->filter()->values();

        // Pagination manual setelah agregasi (karena siswa bisa ada di banyak kelas)
        $perPage = (int) ($validated['per_page'] ?? 20);
        $page = max(1, (int) $request->query('page', 1));
        $total = $rows->count();
        $paged = $rows->forPage($page, $perPage)->values();

        return response()->json([
            'message' => 'Daftar siswa berhasil diambil.',
            'data' => [
                'data' => $paged,
                'current_page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
            'meta' => [
                'classrooms' => $classrooms->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                ])->values(),
            ],
        ]);
    }

    /**
     * Rincian lengkap satu siswa (lintas kelas yang diajar) untuk review.
     * Opsional `classroom_id` untuk fokus ke satu kelas.
     */
    public function studentDetail(Request $request, int $student): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $user->hasAnyRole(['admin', 'guru']),
            403,
            'Hanya Guru atau Admin yang dapat melihat detail siswa.'
        );

        $studentUser = User::find($student);
        abort_unless($studentUser, 404, 'Siswa tidak ditemukan.');

        $classrooms = $this->managedClassrooms($user);
        $classroomIds = $classrooms->pluck('id')->map(fn ($id) => (int) $id)->all();

        if ($request->filled('classroom_id')) {
            $cid = (int) $request->query('classroom_id');
            abort_unless(in_array($cid, $classroomIds, true), 403, 'Kelas ini bukan kelas yang Anda ajar.');
            $classroomIds = [$cid];
        }

        $enrollments = ClassEnrollment::with('student:id,name,email,is_active')
            ->whereIn('classroom_id', $classroomIds)
            ->where('student_id', $studentUser->id)
            ->whereIn('status', ['active', 'completed'])
            ->get();

        abort_unless(
            $enrollments->isNotEmpty(),
            404,
            'Siswa tidak terdaftar di kelas yang Anda ajar.'
        );

        $classroomsById = $classrooms->keyBy('id');

        // Data per kelas
        $classes = [];

        foreach ($enrollments as $enrollment) {
            $classroom = $classroomsById->get($enrollment->classroom_id);
            if (! $classroom) {
                continue;
            }

            // Materi
            $materials = $classroom->materials()
                ->where('is_published', true)
                ->orderBy('sort_order')
                ->get(['id', 'title']);

            $progressMap = LearningProgress::where('enrollment_id', $enrollment->id)
                ->where('status', 'completed')
                ->pluck('material_id')
                ->flip();

            $materialItems = $materials->map(fn ($m) => [
                'id' => $m->id,
                'title' => $m->title,
                'completed' => $progressMap->has($m->id),
            ])->values();

            $totalMaterials = $materials->count();
            $completedMaterials = $materialItems->where('completed', true)->count();

            // Tugas (bukan draft)
            $assignments = $classroom->assignments()
                ->where('status', '!=', 'draft')
                ->orderBy('id')
                ->get(['id', 'title', 'due_at', 'max_score', 'is_required', 'status', 'description', 'xp_reward']);

            $submissions = Submission::with(['grade', 'files'])
                ->whereIn('assignment_id', $assignments->pluck('id'))
                ->where('student_id', $studentUser->id)
                ->get()
                ->keyBy('assignment_id');

            $assignmentItems = $assignments->map(function ($a) use ($submissions) {
                $sub = $submissions->get($a->id);
                $grade = $sub?->grade;

                return [
                    'assignment_id' => $a->id,
                    'title' => $a->title,
                    'description' => $a->description,
                    'due_at' => $a->due_at?->toISOString(),
                    'max_score' => $a->max_score,
                    'xp_reward' => $a->xp_reward,
                    'is_required' => $a->is_required,
                    'submission_id' => $sub?->id,
                    'status' => $sub ? $sub->status : 'not_submitted',
                    'submitted_at' => $sub?->submitted_at?->toISOString(),
                    'submission_text' => $sub?->submission_text,
                    'files' => $sub?->files?->map(fn ($f) => [
                        'id' => $f->id,
                        'file_name' => $f->file_name ?? $f->original_name ?? 'file',
                    ])->values() ?? [],
                    'score' => $grade && $grade->status === 'published' ? (float) $grade->score : null,
                    'grade_status' => $grade?->status,
                    'feedback' => $grade && $grade->status === 'published' ? $grade->feedback : null,
                    'ai_suggested_score' => $grade?->ai_suggested_score,
                    'ai_feedback' => $grade?->ai_feedback,
                ];
            })->values();

            // Ujian (bukan draft)
            $exams = $classroom->exams()
                ->where('status', '!=', 'draft')
                ->orderBy('id')
                ->get(['id', 'title', 'duration_minutes', 'duration_mode', 'max_score', 'passing_score', 'is_required', 'status', 'show_answers_after']);

            $attempts = ExamAttempt::with(['answers.question', 'answers.selectedOption'])
                ->whereIn('exam_id', $exams->pluck('id'))
                ->where('student_id', $studentUser->id)
                ->latest('id')
                ->get()
                ->groupBy('exam_id');

            $examItems = $exams->map(function ($ex) use ($attempts, $classroom) {
                $list = $attempts->get($ex->id, collect());
                $best = $list->firstWhere('status', 'graded');
                $latest = $list->first();
                $passing = $ex->passing_score ?? $classroom->passing_score;

                $latestAttempt = null;
                if ($latest) {
                    $latestAttempt = [
                        'id' => $latest->id,
                        'status' => $latest->status,
                        'total_score' => (float) $latest->total_score,
                        'started_at' => $latest->started_at?->toISOString(),
                        'submitted_at' => $latest->submitted_at?->toISOString(),
                        'answers' => $latest->answers->map(fn ($ans) => [
                            'id' => $ans->id,
                            'question_id' => $ans->question_id,
                            'question_text' => $ans->question?->question_text,
                            'question_type' => $ans->question?->question_type,
                            'question_score' => $ans->question?->score,
                            'has_image' => (bool) $ans->question?->image_path,
                            'rubric' => $ans->question?->rubric,
                            'selected_option_id' => $ans->selected_option_id,
                            'selected_option_text' => $ans->selectedOption?->option_text,
                            'answer_text' => $ans->answer_text,
                            'is_correct' => $ans->is_correct,
                            'score' => $ans->score,
                            'feedback' => $ans->feedback,
                            'ai_suggested_score' => $ans->ai_suggested_score,
                            'ai_feedback' => $ans->ai_feedback,
                            'grading_type' => $ans->grading_type,
                            'status' => $ans->status,
                        ])->values(),
                    ];
                }

                return [
                    'exam_id' => $ex->id,
                    'title' => $ex->title,
                    'duration_minutes' => $ex->duration_minutes,
                    'duration_mode' => $ex->duration_mode,
                    'max_score' => $ex->max_score,
                    'passing_score' => $passing,
                    'is_required' => $ex->is_required,
                    'attempts_count' => $list->count(),
                    'latest_attempt_id' => $latest?->id,
                    'latest_status' => $latest?->status,
                    'best_score' => $best ? (float) $best->total_score : null,
                    'passed' => $best ? (($best->total_score / max(1, $ex->max_score)) * 100) >= $passing : false,
                    'latest_attempt' => $latestAttempt,
                ];
            })->values();

            // Ringkasan nilai
            $scorePercents = collect();
            foreach ($assignmentItems as $item) {
                if ($item['score'] !== null) {
                    $scorePercents->push(($item['score'] / max(1, $item['max_score'])) * 100);
                }
            }
            foreach ($examItems as $item) {
                if ($item['best_score'] !== null) {
                    $scorePercents->push(($item['best_score'] / max(1, $item['max_score'])) * 100);
                }
            }

            $certificate = Certificate::where('enrollment_id', $enrollment->id)->first();

            $pendingReviews = $assignmentItems->filter(fn ($i) => $i['submission_id'] && $i['score'] === null)->count()
                + $examItems->filter(fn ($i) => $i['latest_status'] === 'pending_review')->count();

            $classes[] = [
                'classroom' => [
                    'id' => $classroom->id,
                    'name' => $classroom->name,
                    'class_code' => $classroom->class_code,
                    'passing_score' => $classroom->passing_score,
                ],
                'enrollment' => [
                    'id' => $enrollment->id,
                    'status' => $enrollment->status,
                    'joined_at' => $enrollment->joined_at?->toISOString(),
                    'completed_at' => $enrollment->completed_at?->toISOString(),
                ],
                'summary' => [
                    'total_materials' => $totalMaterials,
                    'completed_materials' => $completedMaterials,
                    'material_progress_pct' => $totalMaterials > 0
                        ? (int) round(($completedMaterials / $totalMaterials) * 100)
                        : 0,
                    'total_assignments' => $assignmentItems->count(),
                    'submitted_assignments' => $assignmentItems->whereNotNull('submission_id')->count(),
                    'total_exams' => $examItems->count(),
                    'completed_exams' => $examItems->where('attempts_count', '>', 0)->count(),
                    'average_score' => $scorePercents->isNotEmpty()
                        ? round($scorePercents->avg(), 1)
                        : null,
                    'passing_score' => $classroom->passing_score,
                    'pending_reviews' => $pendingReviews,
                ],
                'materials' => $materialItems,
                'assignments' => $assignmentItems,
                'exams' => $examItems,
                'certificate' => $certificate ? [
                    'status' => $certificate->status,
                    'certificate_number' => $certificate->certificate_number,
                ] : null,
            ];
        }

        return response()->json([
            'message' => 'Detail siswa berhasil diambil.',
            'data' => [
                'student' => [
                    'id' => $studentUser->id,
                    'name' => $studentUser->name,
                    'email' => $studentUser->email,
                    'is_active' => (bool) $studentUser->is_active,
                ],
                'classes' => collect($classes)->values(),
            ],
        ]);
    }
}
