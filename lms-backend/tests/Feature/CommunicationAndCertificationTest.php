<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CommunicationAndCertificationTest extends TestCase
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

    public function test_discussion_nested_comments_and_schedule_links(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');

        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Jaringan Komputer',
            'class_code' => 'NET12345',
            'class_type' => 'regular',
            'status' => 'active',
        ]);
        $classroom->teachers()->attach($guru->id);

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'NET12345'])
            ->assertCreated();

        $discRes = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/discussions", [
                'title' => 'Tanya Subnetting',
                'content' => 'Bagaimana hitung CIDR /26?',
            ])->assertCreated();

        $discId = $discRes->json('data.id');

        $c1 = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/discussions/{$discId}/comments", [
                'content' => 'Gunakan 2^(32-26) = 64 alamat.',
            ])->assertCreated();

        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/discussions/{$discId}/comments", [
                'parent_id' => $c1->json('data.id'),
                'content' => 'Terima kasih Pak!',
            ])->assertCreated();

        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/discussions/{$discId}")
            ->assertOk()
            ->assertJsonCount(1, 'data.root_comments')
            ->assertJsonCount(1, 'data.root_comments.0.replies');

        $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/schedules", [
                'title' => 'Live Q&A Subnetting',
                'start_at' => now()->addDay()->toIso8601String(),
                'end_at' => now()->addDay()->addHour()->toIso8601String(),
                'meeting_provider' => 'google_meet',
                'meeting_url' => 'https://meet.google.com/abc-defg-hij',
            ])->assertCreated()
            ->assertJsonPath('data.meeting_provider', 'google_meet');
    }

    public function test_certificate_automated_eligibility_gate_and_admin_verification(): void
    {
        $admin = $this->makeUser('admin@example.com', 'admin');
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');

        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => 'Keamanan Siber',
            'class_code' => 'SEC12345',
            'class_type' => 'self_paced',
            'status' => 'active',
            'passing_score' => 75,
        ]);
        $classroom->teachers()->attach($guru->id);

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'SEC12345'])
            ->assertCreated();

        $matId = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/materials", [
                'title' => 'Pengantar OWASP',
                'content_type' => 'text',
                'content_body' => 'Top 10 web vulnerabilities.',
            ])->assertCreated()->json('data.id');

        $assignId = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/assignments", [
                'title' => 'Analisis XSS',
                'max_score' => 100,
                'is_required' => true,
            ])->assertCreated()->json('data.id');

        // Not eligible yet
        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/certificates', ['classroom_id' => $classroom->id])
            ->assertStatus(422);

        // Complete material & pass assignment
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/materials/{$matId}/complete")
            ->assertOk();

        $subId = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/assignments/{$assignId}/submissions", [
                'submission_text' => 'Gunakan output encoding dan CSP.',
            ])->assertCreated()->json('data.id');

        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/submissions/{$subId}/grade", [
                'score' => 80,
            ])->assertOk();

        // Now eligible
        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroom->id}/certificate-eligibility")
            ->assertOk()
            ->assertJsonPath('data.eligible', true);

        $certId = $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/certificates', ['classroom_id' => $classroom->id])
            ->assertCreated()
            ->assertJsonPath('data.status', 'requested')
            ->json('data.id');

        // Guru cannot approve certificate (Admin only)
        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/certificates/{$certId}/approve")
            ->assertStatus(403);

        // Admin approves -> issued + public verification works + notification created
        $approved = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/certificates/{$certId}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'issued');

        $certNumber = $approved->json('data.certificate_number');

        $this->getJson("/api/v1/certificates/verify/{$certNumber}")
            ->assertOk()
            ->assertJsonPath('data.classroom_name', 'Keamanan Siber');

        $this->actingAs($siswa, 'sanctum')
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 2);
    }
}
