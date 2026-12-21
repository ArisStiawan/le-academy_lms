<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(DatabaseSeeder::class);

        $users = [
            ['name' => 'Admin LE Academy', 'email' => 'admin@leacademy.test', 'role' => 'admin'],
            ['name' => 'Guru Demo', 'email' => 'guru@leacademy.test', 'role' => 'guru'],
            ['name' => 'Siswa Demo', 'email' => 'siswa@leacademy.test', 'role' => 'siswa'],
        ];

        foreach ($users as $item) {
            $user = User::firstOrCreate(
                ['email' => $item['email']],
                [
                    'name' => $item['name'],
                    'password' => Hash::make('password123'),
                    'is_active' => true,
                ]
            );
            $user->syncRoles([$item['role']]);
            $user->profile()->firstOrCreate([]);
        }
    }
}
