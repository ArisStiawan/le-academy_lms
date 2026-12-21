<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ExamAttempt;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AssessmentAndGamificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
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

    public function test_assignment_submission_grading_and_private_file(): void
    {
        Storage::fake('local');

        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');
        $outsider = $this->makeUser('outsider@example.com', 'siswa');

        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Basis Data',
            'class_code' => 'DB123456',
            'class_type' => 'regular',
            'status' => 'active',
            'passing_score' => 70,
        ]);
        $classroom->teachers()->attach($guru->id);

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'DB123456'])
            ->assertCreated();

        $assignRes = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/assignments", [
                'title' => 'ERD Tugas 1',
                'max_score' => 100,
                'xp_reward' => 40,
            ])->assertCreated();

        $assignmentId = $assignRes->json('data.id');

        $subRes = $this->actingAs($siswa, 'sanctum')
            ->post("/api/v1/assignments/{$assignmentId}/submissions", [
                'submission_text' => 'Berikut rancangan ERD saya.',
                'files' => [UploadedFile::fake()->create('erd.pdf', 50, 'application/pdf')],
            ])->assertCreated();

        $submissionId = $subRes->json('data.id');
        $fileId = $subRes->json('data.files.0.id');

        $this->actingAs($outsider, 'sanctum')
            ->get("/api/v1/files/submissions/{$fileId}/download")
            ->assertStatus(403);

        $this->actingAs($guru, 'sanctum')
            ->get("/api/v1/files/submissions/{$fileId}/download")
            ->assertOk();

        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/submissions/{$submissionId}/grade", [
                'score' => 85,
                'feedback' => 'Bagus!',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'published');

        $this->actingAs($siswa, 'sanctum')
            ->getJson('/api/v1/gamification/me')
            ->assertOk()
            ->assertJsonPath('data.total_xp', 40);
    }

    public function test_exam_autosave_answer_hiding_essay_verification_and_leaderboard(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');

        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Algoritma',
            'class_code' => 'ALG12345',
            'class_type' => 'regular',
            'status' => 'active',
            'passing_score' => 70,
        ]);
        $classroom->teachers()->attach($guru->id);

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'ALG12345'])
            ->assertCreated();

        $examRes = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/exams", [
                'title' => 'UTS Algoritma',
                'duration_minutes' => 30,
                'xp_reward' => 60,
                'questions' => [
                    [
                        'question_text' => 'Kompleksitas binary search?',
                        'question_type' => 'multiple_choice',
                        'score' => 50,
                        'options' => [
                            ['option_text' => 'O(log n)', 'is_correct' => true],
                            ['option_text' => 'O(n^2)', 'is_correct' => false],
                        ],
                    ],
                    [
                        'question_text' => 'Jelaskan rekursi.',
                        'question_type' => 'essay',
                        'score' => 50,
                    ],
                ],
            ])->assertCreated();

        $examId = $examRes->json('data.id');
        $mcQuestion = $examRes->json('data.questions.0');
        $essayQuestion = $examRes->json('data.questions.1');
        $correctOptionId = $mcQuestion['options'][0]['id'];

        $startRes = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exams/{$examId}/attempts")
            ->assertCreated();

        // Key answers must never be exposed to student
        $this->assertArrayNotHasKey('is_correct', $startRes->json('data.questions.0.options.0'));

        $attemptId = $startRes->json('data.attempt.id');

        // Autosave answers
        $this->actingAs($siswa, 'sanctum')
            ->putJson("/api/v1/exam-attempts/{$attemptId}/answers", [
                'answers' => [
                    ['question_id' => $mcQuestion['id'], 'selected_option_id' => $correctOptionId],
                    ['question_id' => $essayQuestion['id'], 'answer_text' => 'Fungsi yang memanggil dirinya sendiri.'],
                ],
            ])->assertOk();

        // Submit -> MC graded, essay pending review
        $submitRes = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attemptId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending_review')
            ->assertJsonPath('data.total_score', 50);

        $essayAnswerId = collect($submitRes->json('data.answers'))
            ->firstWhere('question_id', $essayQuestion['id'])['id'];

        // Guru grades essay -> attempt becomes graded and awards 60 XP
        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/exam-answers/{$essayAnswerId}/grade", [
                'score' => 40,
                'feedback' => 'Tepat.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'graded')
            ->assertJsonPath('data.total_score', 90);

        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/leaderboard?classroom_id={$classroom->id}")
            ->assertOk()
            ->assertJsonPath('data.0.total_xp', 60);

        // Max attempts check (default 1)
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exams/{$examId}/attempts")
            ->assertStatus(422);

        // Verify expired attempt auto-finalizes on autosave
        $attempt2 = ExamAttempt::create([
            'exam_id' => $examId,
            'student_id' => $siswa->id,
            'started_at' => now()->subHour(),
            'expires_at' => now()->subMinutes(5),
            'status' => 'in_progress',
        ]);

        $this->actingAs($siswa, 'sanctum')
            ->putJson("/api/v1/exam-attempts/{$attempt2->id}/answers", [
                'answers' => [
                    ['question_id' => $mcQuestion['id'], 'selected_option_id' => $correctOptionId],
                ],
            ])->assertStatus(422);
    }
}
