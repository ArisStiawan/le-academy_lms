<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ClassroomAndMaterialTest extends TestCase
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

    public function test_classroom_creation_join_co_teacher_and_isolation(): void
    {
        $guru1 = $this->makeUser('guru1@example.com', 'guru');
        $guru2 = $this->makeUser('guru2@example.com', 'guru');
        $siswa1 = $this->makeUser('siswa1@example.com', 'siswa');
        $outsider = $this->makeUser('outsider@example.com', 'siswa');

        $classRes = $this->actingAs($guru1, 'sanctum')
            ->postJson('/api/v1/classrooms', [
                'name' => 'Pemrograman Web Lanjut',
                'class_type' => 'regular',
                'passing_score' => 75,
            ])
            ->assertCreated();

        $classroomId = $classRes->json('data.id');
        $classCode = $classRes->json('data.class_code');

        // Assign co-teacher
        $this->actingAs($guru1, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroomId}/teachers", [
                'teacher_id' => $guru2->id,
            ])
            ->assertOk();

        // Co-teacher can update classroom
        $this->actingAs($guru2, 'sanctum')
            ->patchJson("/api/v1/classrooms/{$classroomId}", [
                'description' => 'Updated by co-teacher',
            ])
            ->assertOk();

        // Siswa1 joins by code -> active immediately
        $this->actingAs($siswa1, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => $classCode])
            ->assertCreated()
            ->assertJsonPath('data.status', 'active');

        // Outsider cannot see classroom
        $this->actingAs($outsider, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroomId}")
            ->assertStatus(403);
    }

    public function test_material_private_attachment_and_idempotent_xp(): void
    {
        Storage::fake('local');

        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');
        $outsider = $this->makeUser('outsider@example.com', 'siswa');

        $classRes = $this->actingAs($guru, 'sanctum')
            ->postJson('/api/v1/classrooms', [
                'name' => 'AI Dasar',
                'class_type' => 'self_paced',
            ])->assertCreated();

        $classroomId = $classRes->json('data.id');
        $classCode = $classRes->json('data.class_code');

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => $classCode])
            ->assertCreated();

        $matRes = $this->actingAs($guru, 'sanctum')
            ->post("/api/v1/classrooms/{$classroomId}/materials", [
                'title' => 'Modul 1 PDF',
                'content_type' => 'document',
                'xp_reward' => 25,
                'files' => [UploadedFile::fake()->create('modul1.pdf', 100, 'application/pdf')],
            ])
            ->assertCreated();

        $materialId = $matRes->json('data.id');
        $attachmentId = $matRes->json('data.attachments.0.id');

        // File path must not be leaked in JSON
        $this->assertArrayNotHasKey('file_path', $matRes->json('data.attachments.0'));

        // Outsider forbidden from downloading attachment
        $this->actingAs($outsider, 'sanctum')
            ->get("/api/v1/files/materials/{$attachmentId}/download")
            ->assertStatus(403);

        // Enrolled siswa can download attachment
        $this->actingAs($siswa, 'sanctum')
            ->get("/api/v1/files/materials/{$attachmentId}/download")
            ->assertOk();

        // Mark complete twice -> XP awarded once (25 XP)
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/materials/{$materialId}/complete")
            ->assertOk()
            ->assertJsonPath('data.user_level.total_xp', 25);

        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/materials/{$materialId}/complete")
            ->assertOk()
            ->assertJsonPath('data.user_level.total_xp', 25);
    }
}
