<?php

namespace App\Http\Controllers\Api\V1;

use App\Contracts\LlmClientInterface;
use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\AiSetting;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\ExamAnswer;
use App\Models\Grade;
use App\Models\LearningProgress;
use App\Models\Submission;
use App\Services\Ai\RagRetrieverService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AiController extends Controller
{
    public function __construct(
        private LlmClientInterface $llm,
        private RagRetrieverService $rag,
    ) {}

    public function conversations(Request $request): JsonResponse
    {
        $conversations = AiConversation::with('classroom:id,name')
            ->where('user_id', $request->user()->id)
            ->latest('updated_at')
            ->paginate(20);

        return response()->json([
            'message' => 'Daftar percakapan AI berhasil diambil.',
            'data' => $conversations,
        ]);
    }

    public function createConversation(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'classroom_id' => ['nullable', 'integer', 'exists:classrooms,id'],
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        if (! empty($validated['classroom_id'])) {
            $classroom = Classroom::findOrFail($validated['classroom_id']);
            abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke kelas ini.');
        }

        $conversation = AiConversation::create([
            'user_id' => $user->id,
            'classroom_id' => $validated['classroom_id'] ?? null,
            'title' => $validated['title'] ?? 'Sesi Belajar AI',
        ]);

        return response()->json([
            'message' => 'Percakapan AI berhasil dibuat.',
            'data' => $conversation->load('classroom:id,name'),
        ], 201);
    }

    public function showConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        abort_unless((int) $conversation->user_id === (int) $request->user()->id, 403, 'Percakapan AI ini bersifat privat.');

        return response()->json([
            'message' => 'Detail percakapan AI berhasil diambil.',
            'data' => $conversation->load(['classroom:id,name', 'messages']),
        ]);
    }

    public function deleteConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        abort_unless((int) $conversation->user_id === (int) $request->user()->id, 403, 'Percakapan AI ini bersifat privat.');

        $conversation->delete();

        return response()->json(['message' => 'Percakapan AI berhasil dihapus.']);
    }

    public function sendMessage(Request $request, AiConversation $conversation): JsonResponse|StreamedResponse
    {
        $user = $request->user();
        abort_unless((int) $conversation->user_id === (int) $user->id, 403, 'Percakapan AI ini bersifat privat.');

        if ($conversation->classroom_id) {
            $classroom = Classroom::findOrFail($conversation->classroom_id);
            abort_unless($classroom->canAccess($user), 403, 'Kamu tidak lagi memiliki akses ke kelas ini.');
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
            'stream' => ['sometimes', 'boolean'],
        ]);

        // Cek kuota harian siswa
        $settings = AiSetting::query()->first();
        $quota = $settings?->daily_quota_per_student ?? 50;
        if ($user->hasRole('siswa')) {
            $usedToday = AiMessage::whereHas('conversation', fn ($q) => $q->where('user_id', $user->id))
                ->where('sender_type', 'user')
                ->whereDate('created_at', today())
                ->count();

            if ($usedToday >= $quota) {
                return response()->json([
                    'message' => "Batas kuota harian AI ({$quota} pesan/hari) telah tercapai.",
                ], 429);
            }
        }

        $userMessage = AiMessage::create([
            'conversation_id' => $conversation->id,
            'sender_type' => 'user',
            'message' => $validated['message'],
        ]);

        $contexts = $this->rag->retrieve($user, $validated['message'], $conversation->classroom_id, 4);
        $messagesPayload = $this->buildPromptMessages($conversation, $validated['message'], $contexts);
        $references = array_map(fn ($c) => [
            'material_id' => $c['material_id'],
            'material_title' => $c['material_title'],
            'classroom_id' => $c['classroom_id'],
            'score' => $c['score'],
        ], $contexts);

        if ($request->boolean('stream') || str_contains((string) $request->header('Accept'), 'text/event-stream')) {
            return response()->stream(function () use ($conversation, $messagesPayload, $references) {
                $emit = function (string $event, array $payload) {
                    echo "event: {$event}\n";
                    echo 'data: '.json_encode($payload, JSON_UNESCAPED_UNICODE)."\n\n";
                    if (ob_get_level() > 0) {
                        @ob_flush();
                    }
                    flush();
                };

                $emit('references', ['references' => $references]);

                $result = $this->llm->streamChat($messagesPayload, function (string $delta) use ($emit) {
                    $emit('delta', ['text' => $delta]);
                });

                $assistantMsg = AiMessage::create([
                    'conversation_id' => $conversation->id,
                    'sender_type' => 'assistant',
                    'message' => $result['content'],
                    'references_json' => $references,
                    'model_name' => $result['model'],
                    'token_usage' => $result['token_usage'],
                ]);

                $conversation->touch();
                $emit('done', ['message' => $assistantMsg]);
            }, 200, [
                'Content-Type' => 'text/event-stream',
                'Cache-Control' => 'no-cache',
                'X-Accel-Buffering' => 'no',
            ]);
        }

        $result = $this->llm->chat($messagesPayload);

        $assistantMsg = AiMessage::create([
            'conversation_id' => $conversation->id,
            'sender_type' => 'assistant',
            'message' => $result['content'],
            'references_json' => $references,
            'model_name' => $result['model'],
            'token_usage' => $result['token_usage'],
        ]);

        $conversation->touch();

        return response()->json([
            'message' => 'Respons AI berhasil dibuat.',
            'data' => [
                'user_message' => $userMessage,
                'assistant_message' => $assistantMsg,
                'references' => $references,
            ],
        ]);
    }

    public function recommendations(Request $request): JsonResponse
    {
        $user = $request->user();
        $enrollments = ClassEnrollment::with(['classroom.materials' => fn ($q) => $q->where('is_published', true)->orderBy('sort_order')])
            ->where('student_id', $user->id)
            ->whereIn('status', ['active', 'completed'])
            ->get();

        $recommendations = [];
        foreach ($enrollments as $enrollment) {
            $completedIds = LearningProgress::where('enrollment_id', $enrollment->id)
                ->where('status', 'completed')
                ->pluck('material_id')
                ->all();

            $pending = $enrollment->classroom->materials
                ->filter(fn ($m) => ! in_array($m->id, $completedIds, true))
                ->take(3)
                ->values();

            if ($pending->isNotEmpty()) {
                $recommendations[] = [
                    'classroom' => $enrollment->classroom->only('id', 'name'),
                    'reason' => 'Materi belum diselesaikan',
                    'suggested_materials' => $pending->map->only('id', 'title', 'content_type'),
                ];
            }
        }

        return response()->json([
            'message' => 'Rekomendasi belajar berhasil diambil.',
            'data' => $recommendations,
        ]);
    }

    public function progressAnalysis(Request $request): JsonResponse
    {
        $user = $request->user();
        $enrollments = ClassEnrollment::with('classroom:id,name,passing_score')
            ->where('student_id', $user->id)
            ->whereIn('status', ['active', 'completed'])
            ->get();

        $summaryLines = [];
        $uncompleted = [];
        foreach ($enrollments as $enrollment) {
            $totalMat = $enrollment->classroom->materials()->where('is_published', true)->count();
            $doneMat = LearningProgress::where('enrollment_id', $enrollment->id)
                ->where('status', 'completed')
                ->count();
            $summaryLines[] = "- Kelas {$enrollment->classroom->name}: {$doneMat}/{$totalMat} materi selesai.";
            if ($doneMat < $totalMat) {
                $uncompleted[] = $enrollment->classroom->name;
            }
        }

        $prompt = [
            [
                'role' => 'system',
                'content' => 'Anda adalah AI Progress Advisor LE Academy. Analisis progres belajar siswa secara singkat, objektif, dan beri rekomendasi langkah belajar berikutnya dalam Bahasa Indonesia.',
            ],
            [
                'role' => 'user',
                'content' => empty($summaryLines)
                    ? 'Siswa belum bergabung ke kelas manapun.'
                    : "Ringkasan progres:\n".implode("\n", $summaryLines),
            ],
        ];

        $aiResult = $this->llm->chat($prompt);

        return response()->json([
            'message' => 'Analisis progres AI berhasil dibuat.',
            'data' => [
                'analysis' => $aiResult['content'],
                'focus_classrooms' => $uncompleted,
                'model' => $aiResult['model'],
            ],
        ]);
    }

    /**
     * Analitik agregat AI tingkat kelas untuk Guru/Admin (tanpa membuka transkrip individu siswa).
     */
    public function classroomInsights(Request $request, Classroom $classroom): JsonResponse
    {
        abort_unless($classroom->canManage($request->user()), 403, 'Hanya Admin atau Guru kelas yang berhak melihat analitik AI kelas.');

        $totalConversations = AiConversation::where('classroom_id', $classroom->id)->count();
        $activeStudentsCount = AiConversation::where('classroom_id', $classroom->id)
            ->distinct('user_id')
            ->count('user_id');

        $assistantMessages = AiMessage::whereHas('conversation', fn ($q) => $q->where('classroom_id', $classroom->id))
            ->where('sender_type', 'assistant')
            ->get(['references_json', 'token_usage']);

        $materialHits = [];
        foreach ($assistantMessages as $msg) {
            foreach ($msg->references_json ?? [] as $ref) {
                $title = $ref['material_title'] ?? 'Umum';
                $materialHits[$title] = ($materialHits[$title] ?? 0) + 1;
            }
        }
        arsort($materialHits);

        $topTopics = collect($materialHits)->take(5)->map(fn ($count, $title) => [
            'material_title' => $title,
            'query_hits' => $count,
        ])->values();

        return response()->json([
            'message' => 'Analitik AI agregat kelas berhasil diambil.',
            'data' => [
                'classroom_id' => $classroom->id,
                'total_conversations' => $totalConversations,
                'active_ai_users' => $activeStudentsCount,
                'total_assistant_responses' => $assistantMessages->count(),
                'total_tokens' => (int) $assistantMessages->sum('token_usage'),
                'top_referenced_materials' => $topTopics,
            ],
        ]);
    }

    /**
     * AI-Assisted Grading Draft untuk submission tugas (dipicu on-demand oleh Guru).
     */
    public function draftGradeSubmission(Request $request, Submission $submission): JsonResponse
    {
        $user = $request->user();
        $assignment = $submission->assignment;
        abort_unless($assignment->classroom->canManage($user), 403, 'Kamu tidak berhak membuat draf penilaian tugas ini.');

        $fileNote = $submission->files()->exists()
            ? "\n(Catatan: siswa juga melampirkan file; AI belum dapat membaca isi lampiran, nilai berdasarkan teks jawaban saja.)"
            : '';
        $prompt = [
            [
                'role' => 'system',
                'content' => 'Anda adalah asisten penilai untuk Guru. Berikan saran skor numerik (0..'.$assignment->max_score.') dan feedback konstruktif dalam format JSON: {"suggested_score": number, "feedback": string}.',
            ],
            [
                'role' => 'user',
                'content' => "Judul Tugas: {$assignment->title}\nDeskripsi: {$assignment->description}\nSkor Maks: {$assignment->max_score}\nJawaban Siswa:\n{$submission->submission_text}{$fileNote}",
            ],
        ];

        $res = $this->llm->chat($prompt);
        $parsed = $this->parseGradingJson($res['content'], $assignment->max_score);

        $grade = Grade::updateOrCreate(
            ['submission_id' => $submission->id],
            [
                'ai_suggested_score' => $parsed['score'],
                'ai_feedback' => $parsed['feedback'],
                'status' => 'draft',
                'grading_type' => 'ai_assisted',
            ]
        );

        AuditLogger::log($user, 'ai.grade_draft_submission', 'submission', $submission->id);

        return response()->json([
            'message' => 'Draf penilaian AI berhasil dibuat (menunggu konfirmasi Guru).',
            'data' => $grade,
        ]);
    }

    /**
     * AI-Assisted Grading Draft untuk jawaban esai ujian.
     */
    public function draftGradeExamAnswer(Request $request, ExamAnswer $answer): JsonResponse
    {
        $user = $request->user();
        $question = $answer->question;
        $classroom = $answer->attempt->exam->classroom;

        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak membuat draf penilaian jawaban ini.');
        abort_unless($question->question_type === 'essay', 422, 'Hanya soal esai yang didukung untuk draf penilaian AI.');

        $rubric = $question->rubric ? "\nPedoman Penilaian (rubrik): {$question->rubric}" : '';
        $prompt = [
            [
                'role' => 'system',
                'content' => 'Anda adalah asisten penilai ujian esai untuk Guru. Kembalikan JSON valid: {"suggested_score": number, "feedback": string} dengan skor 0..'.$question->score.'.',
            ],
            [
                'role' => 'user',
                'content' => "Pertanyaan: {$question->question_text}\nSkor Maks: {$question->score}{$rubric}\nJawaban Siswa:\n{$answer->answer_text}",
            ],
        ];

        $res = $this->llm->chat($prompt);
        $parsed = $this->parseGradingJson($res['content'], $question->score);

        $answer->update([
            'ai_suggested_score' => $parsed['score'],
            'ai_feedback' => $parsed['feedback'],
            'grading_type' => 'ai_assisted',
            'status' => 'draft',
        ]);

        AuditLogger::log($user, 'ai.grade_draft_exam_answer', 'exam_answer', $answer->id);

        return response()->json([
            'message' => 'Draf penilaian esai AI berhasil dibuat (menunggu konfirmasi Guru).',
            'data' => $answer->fresh(),
        ]);
    }

    public function getSettings(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasRole('admin'), 403, 'Hanya Admin yang berhak mengakses pengaturan AI.');

        $settings = AiSetting::query()->first();

        return response()->json([
            'message' => 'Pengaturan AI berhasil diambil.',
            'data' => [
                'settings' => $settings,
                'has_api_key' => ! empty(config('services.ai.api_key')),
            ],
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('admin'), 403, 'Hanya Admin yang berhak mengubah pengaturan AI.');

        $validated = $request->validate([
            'provider' => ['sometimes', 'string', 'max:50'],
            'base_url' => ['nullable', 'url', 'max:255'],
            'chat_model' => ['sometimes', 'string', 'max:100'],
            'embedding_model' => ['sometimes', 'string', 'max:100'],
            'daily_quota_per_student' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'retention_days' => ['sometimes', 'integer', 'min:1', 'max:3650'],
        ]);

        $settings = AiSetting::query()->first() ?? new AiSetting;
        $settings->fill($validated);
        $settings->updated_by = $user->id;
        $settings->save();

        AuditLogger::log($user, 'ai.settings_updated', 'ai_setting', $settings->id);

        return response()->json([
            'message' => 'Pengaturan AI berhasil diperbarui.',
            'data' => $settings->fresh(),
        ]);
    }

    public function usageStats(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasRole('admin'), 403, 'Hanya Admin yang berhak melihat statistik penggunaan AI.');

        $totalConversations = AiConversation::count();
        $totalMessages = AiMessage::count();
        $totalTokens = (int) AiMessage::sum('token_usage');
        $todayQueries = AiMessage::where('sender_type', 'user')->whereDate('created_at', today())->count();

        $topClassrooms = AiConversation::select('classroom_id', DB::raw('COUNT(*) as conversations_count'))
            ->whereNotNull('classroom_id')
            ->groupBy('classroom_id')
            ->orderByDesc('conversations_count')
            ->limit(5)
            ->with('classroom:id,name')
            ->get();

        return response()->json([
            'message' => 'Statistik penggunaan AI berhasil diambil.',
            'data' => [
                'total_conversations' => $totalConversations,
                'total_messages' => $totalMessages,
                'total_tokens' => $totalTokens,
                'today_queries' => $todayQueries,
                'top_classrooms' => $topClassrooms,
            ],
        ]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $contexts
     * @return array<int, array{role:string, content:string}>
     */
    private function buildPromptMessages(AiConversation $conversation, string $userInput, array $contexts): array
    {
        $contextText = empty($contexts)
            ? 'Tidak ada potongan materi kelas yang cocok ditemukan.'
            : collect($contexts)->map(fn ($c, $i) => "[Sumber ".($i + 1)." - {$c['material_title']}]\n{$c['excerpt']}")->implode("\n\n");

        $systemPrompt = implode("\n", [
            'Anda adalah AI Learning Assistant untuk LE Academy.',
            'Aturan wajib:',
            '1. Prioritaskan konteks materi kelas berikut untuk menjawab; sebutkan judul materi rujukan jika tersedia.',
            '2. Bedakan secara jelas informasi dari materi kelas dengan pengetahuan umum.',
            '3. Jika jawaban tidak ditemukan di materi kelas, nyatakan hal tersebut dengan jujur.',
            '4. Berikan petunjuk dan penjelasan konsep, JANGAN mengerjakan atau menyelesaikan tugas/ujian secara utuh menggantikan siswa.',
            '',
            "Konteks Materi Kelas:\n{$contextText}",
        ]);

        $history = $conversation->messages()
            ->latest('id')
            ->limit(8)
            ->get()
            ->reverse()
            ->map(fn (AiMessage $m) => [
                'role' => $m->sender_type === 'assistant' ? 'assistant' : 'user',
                'content' => $m->message,
            ])
            ->values()
            ->all();

        return array_merge(
            [['role' => 'system', 'content' => $systemPrompt]],
            $history
        );
    }

    /**
     * @return array{score:float, feedback:string}
     */
    private function parseGradingJson(string $raw, int $maxScore): array
    {
        if (preg_match('/\{.*\}/s', $raw, $m)) {
            $decoded = json_decode($m[0], true);
            if (is_array($decoded) && isset($decoded['suggested_score'])) {
                $score = max(0, min($maxScore, (float) $decoded['suggested_score']));

                return [
                    'score' => round($score, 2),
                    'feedback' => (string) ($decoded['feedback'] ?? $raw),
                ];
            }
        }

        return [
            'score' => round($maxScore * 0.7, 2),
            'feedback' => $raw,
        ];
    }
}
