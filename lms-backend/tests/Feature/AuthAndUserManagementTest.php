<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthAndUserManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_register_creates_siswa_only_and_login_logout_work(): void
    {
        $res = $this->postJson('/api/v1/auth/register', [
            'name' => 'Budi Siswa',
            'email' => 'budi@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'role' => 'admin',
        ]);

        $res->assertCreated()
            ->assertJsonPath('data.roles.0', 'siswa');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'budi@example.com',
            'password' => 'password123',
        ]);

        $login->assertOk()
            ->assertJsonStructure(['data' => ['token', 'token_type', 'user', 'roles']]);

        $token = $login->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'budi@example.com');

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_inactive_user_cannot_login(): void
    {
        User::create([
            'name' => 'Nonaktif',
            'email' => 'off@example.com',
            'password' => Hash::make('password123'),
            'is_active' => false,
        ])->syncRoles(['siswa']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'off@example.com',
            'password' => 'password123',
        ])->assertStatus(403);
    }

    public function test_profile_and_password_update(): void
    {
        $user = User::create([
            'name' => 'Sari',
            'email' => 'sari@example.com',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $user->syncRoles(['siswa']);
        $user->profile()->create([]);

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/v1/profile', [
                'name' => 'Sari Updated',
                'phone' => '08123456789',
                'bio' => 'Pelajar aktif',
            ])
            ->assertOk()
            ->assertJsonPath('data.user.name', 'Sari Updated')
            ->assertJsonPath('data.user.profile.phone', '08123456789');

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/v1/profile/password', [
                'current_password' => 'password123',
                'password' => 'newpassword123',
                'password_confirmation' => 'newpassword123',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('newpassword123', $user->fresh()->password));
    }

    public function test_admin_can_manage_users_and_non_admin_is_forbidden(): void
    {
        $admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@example.com',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $admin->syncRoles(['admin']);

        $siswa = User::create([
            'name' => 'Siswa',
            'email' => 'siswa@example.com',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $siswa->syncRoles(['siswa']);

        $this->actingAs($siswa, 'sanctum')
            ->getJson('/api/v1/users')
            ->assertStatus(403);

        $created = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/users', [
                'name' => 'Pak Guru',
                'email' => 'guru@example.com',
                'password' => 'password123',
                'role' => 'guru',
            ])
            ->assertCreated()
            ->json('data');

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/users/{$created['id']}", [
                'is_active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/users/{$admin->id}", [
                'role' => 'siswa',
            ])
            ->assertStatus(422);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/activity-logs')
            ->assertOk();
    }
}
