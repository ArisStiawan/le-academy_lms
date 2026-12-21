<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Rename sisa identitas lama "Maxy Academy" pada data demo:
 * email @maxy.test → @le.test, dan judul notifikasi penyambutan.
 */
return new class extends Migration
{
    public function up(): void
    {
        $users = DB::table('users')->where('email', 'like', '%@maxy.test')->get();

        foreach ($users as $user) {
            $newEmail = str_replace('@maxy.test', '@le.test', $user->email);

            // Lewati bila email baru sudah dipakai (menghindari bentrok unique).
            if (DB::table('users')->where('email', $newEmail)->exists()) {
                continue;
            }

            DB::table('users')
                ->where('id', $user->id)
                ->update(['email' => $newEmail, 'updated_at' => now()]);
        }

        DB::table('notifications')
            ->where('title', 'like', '%Maxy Academy%')
            ->update([
                'title' => DB::raw("replace(title, 'Maxy Academy', 'LE Academy')"),
                'updated_at' => now(),
            ]);

        DB::table('notifications')
            ->where('message', 'like', '%Maxy Academy%')
            ->update([
                'message' => DB::raw("replace(message, 'Maxy Academy', 'LE Academy')"),
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        // Tidak dikembalikan: penamaan lama sudah tidak dipakai.
    }
};
