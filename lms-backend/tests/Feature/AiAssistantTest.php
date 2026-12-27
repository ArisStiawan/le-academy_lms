<?php

namespace Tests\Feature;

use App\Contracts\LlmClientInterface;
use App\Models\AiSetting;
use App\Models\Classroom;
use App\Models\KnowledgeChunk;
use App\Models\User;
use App\Services\Ai\OpenAiCompatibleClient;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiAssistantTest extends TestCase
{
    use RefreshDatabase;

    public function test_chat_requests_a_single_json_response_from_provider(): void
    {
        config(['services.ai.api_key' => 'test']);
        Http::fake(['*' => Http::response(['choices' => [['message' => ['content' => '37']]]])]);

        $result = (new OpenAiCompatibleClient)->chat([['role' => 'user', 'content' => 'Berapa?']]);

        Http::assertSent(fn ($request) => $request['stream'] === false);
        $this->assertSame('37', $result['content']);
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        $this->app->bind(LlmClientInterface::class, fn () => new class implements LlmClientInterface
        {
            public function chat(array $messages, ?string $model = null): array
            {
                $system = $messages[0]['content'] ?? '';
                if (str_contains($system, 'suggested_score')) {
                    return [
                        'content' => '{"suggested_score": 88, "feedback": "Penjelasan cukup lengkap."}',
                        'model' => 'mock-gpt',
                        'token_usage' => 42,
                    ];
                }

                return [
                    'content' => 'Berdasarkan materi kelas, normalisasi mencegah redundansi data.',
                    'model' => 'mock-gpt',
                    'token_usage' => 35,
                ];
            }

            public function streamChat(array $messages, callable $onDelta, ?string $model = null): array
            {
                $onDelta('Berdasarkan ');
                $onDelta('materi kelas.');

                return [
                    'content' => 'Berdasarkan materi kelas.',
                    'model' => 'mock-gpt',
                    'token_usage' => 20,
                ];
            }

            public function embed(string $text, ?string $model = null): array
            {
                $v = [0.0, 0.0, 0.0, 0.0];
                $lower = mb_strtolower($text);
                $v[0] = str_contains($lower, 'normalisasi') ? 1.0 : 0.1;
                $v[1] = str_contains($lower, 'rahasia') ? 1.0 : 0.1;
                $v[2] = 0.5;
                $v[3] = 0.2;

                return $v;
            }
        });
    }

    private function makeUser(string $email, string $role): User
    {
        $user = User::create([
            'name' => ucfirst($role),
            'email' => $email,
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $user->syncRoles([$role]);

        return $user;
    }

    public function test_rag_indexing_classroom_isolation_privacy_and_quota(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswaA = $this->makeUser('siswaa@example.com', 'siswa');
        $siswaB = $this->makeUser('siswab@example.com', 'siswa');

        $classA = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Basis Data A',
            'class_code' => 'CLSA1234',
            'class_type' => 'regular',
            'status' => 'active',
        ]);
        $classA->teachers()->attach($guru->id);

        $classB = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Kelas Rahasia B',
            'class_code' => 'CLSB1234',
            'class_type' => 'regular',
            'status' => 'active',
        ]);
        $classB->teachers()->attach($guru->id);

        $this->actingAs($siswaA, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'CLSA1234'])
            ->assertCreated();
        $this->actingAs($siswaB, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'CLSB1234'])
            ->assertCreated();

        // Creating materials triggers IndexMaterialForRagJob (sync in test)
        $matA = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classA->id}/materials", [
                'title' => 'Normalisasi 3NF',
                'content_type' => 'text',
                'content_body' => 'Normalisasi database mengurangi anomali dan redundansi.',
            ])->assertCreated()->json('data.id');

        $matB = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classB->id}/materials", [
                'title' => 'Dokumen Rahasia Kelas B',
                'content_type' => 'text',
                'content_body' => 'Materi rahasia hanya untuk kelas B.',
            ])->assertCreated()->json('data.id');

        $this->assertGreaterThan(0, KnowledgeChunk::where('material_id', $matA)->count());
        $this->assertGreaterThan(0, KnowledgeChunk::where('material_id', $matB)->count());

        // Siswa A creates conversation in Class A
        $convId = $this->actingAs($siswaA, 'sanctum')
            ->postJson('/api/v1/ai/conversations', [
                'classroom_id' => $classA->id,
                'title' => 'Tanya Normalisasi',
            ])->assertCreated()->json('data.id');

        // Send message -> cites Class A material, never Class B
        $msgRes = $this->actingAs($siswaA, 'sanctum')
            ->postJson("/api/v1/ai/conversations/{$convId}/messages", [
                'message' => 'Apa fungsi normalisasi dan rahasia kelas B?',
            ])->assertOk();

        $refs = collect($msgRes->json('data.references'));
        $this->assertTrue($refs->contains('material_id', $matA));
        $this->assertFalse($refs->contains('material_id', $matB));

        // Privacy: neither Guru nor Siswa B can view Siswa A's transcript
        $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/ai/conversations/{$convId}")
            ->assertStatus(403);
        $this->actingAs($siswaB, 'sanctum')
            ->getJson("/api/v1/ai/conversations/{$convId}")
            ->assertStatus(403);

        // SSE streaming works
        $streamRes = $this->actingAs($siswaA, 'sanctum')
            ->post("/api/v1/ai/conversations/{$convId}/messages", [
                'message' => 'Ringkas lagi dong',
                'stream' => true,
            ]);
        $streamRes->assertOk();
        $this->assertStringContainsString('text/event-stream', (string) $streamRes->headers->get('Content-Type'));
        $streamed = $streamRes->streamedContent();
        $this->assertStringContainsString('event: delta', $streamed);
        $this->assertStringContainsString('event: done', $streamed);

        // Quota enforcement (2 messages already sent today; set quota=2)
        AiSetting::query()->first()->update(['daily_quota_per_student' => 2]);
        $this->actingAs($siswaA, 'sanctum')
            ->postJson("/api/v1/ai/conversations/{$convId}/messages", [
                'message' => 'Pesan ke-3 harus ditolak',
            ])->assertStatus(429);

        // Guru gets aggregated classroom insights without transcripts
        $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classA->id}/ai-insights")
            ->assertOk()
            ->assertJsonPath('data.total_conversations', 1)
            ->assertJsonPath('data.active_ai_users', 1);
    }

    public function test_ai_grading_draft_hidden_until_guru_confirms_and_admin_settings(): void
    {
        $admin = $this->makeUser('admin@example.com', 'admin');
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');

        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Pemrograman',
            'class_code' => 'PRG12345',
            'class_type' => 'regular',
            'status' => 'active',
        ]);
        $classroom->teachers()->attach($guru->id);

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'PRG12345'])
            ->assertCreated();

        $assignId = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/assignments", [
                'title' => 'Esai OOP',
                'max_score' => 100,
            ])->assertCreated()->json('data.id');

        $subId = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/assignments/{$assignId}/submissions", [
                'submission_text' => 'Enkapsulasi melindungi state internal objek.',
            ])->assertCreated()->json('data.id');

        // Guru triggers AI draft grading
        $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/submissions/{$subId}/ai-grade-draft")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.ai_suggested_score', 88);

        // Student cannot see draft grade
        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/assignments/{$assignId}")
            ->assertOk()
            ->assertJsonPath('data.my_submission.grade', null);

        // Guru confirms final grade
        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/submissions/{$subId}/grade", [
                'score' => 90,
                'feedback' => 'Bagus sekali.',
                'grading_type' => 'ai_assisted',
            ])->assertOk()
            ->assertJsonPath('data.status', 'published');

        // Student now sees published grade without AI internal fields
        $studentView = $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/assignments/{$assignId}")
            ->assertOk();
        $this->assertEquals(90, $studentView->json('data.my_submission.grade.score'));
        $this->assertArrayNotHasKey('ai_suggested_score', $studentView->json('data.my_submission.grade'));

        // Recommendations & progress analysis
        $this->actingAs($siswa, 'sanctum')
            ->getJson('/api/v1/ai/recommendations')
            ->assertOk();
        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/ai/progress-analysis')
            ->assertOk()
            ->assertJsonPath('data.model', 'mock-gpt');

        // Admin AI settings & usage stats
        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/ai/settings', [
                'daily_quota_per_student' => 75,
                'retention_days' => 120,
            ])->assertOk()
            ->assertJsonPath('data.daily_quota_per_student', 75);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/ai/usage')
            ->assertOk();
    }
}
