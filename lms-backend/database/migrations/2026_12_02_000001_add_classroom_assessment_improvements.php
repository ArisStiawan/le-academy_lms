<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Lampiran file dari Guru untuk tugas
        Schema::create('assignment_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->constrained('assignments')->cascadeOnDelete();
            $table->string('file_name');
            $table->string('storage_disk', 32)->default('local');
            $table->string('file_path');
            $table->string('mime_type', 128);
            $table->unsignedBigInteger('file_size');
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::table('exams', function (Blueprint $table) {
            // overall = durasi seluruh ujian, per_question = durasi tiap soal
            $table->string('duration_mode', 20)->default('overall');
            $table->boolean('show_answers_after')->default(false);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->text('rubric')->nullable();
            $table->string('image_path')->nullable();
            $table->string('image_mime', 128)->nullable();
        });

        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->unsignedInteger('current_question_index')->default(0);
            $table->timestamp('current_question_expires_at')->nullable();
            // index tertinggi yang pernah dicapai (mencegah siswa kembali ke soal sebelumnya)
            $table->unsignedInteger('last_question_index')->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->dropColumn(['current_question_index', 'current_question_expires_at', 'last_question_index']);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->dropColumn(['duration_seconds', 'rubric', 'image_path', 'image_mime']);
        });

        Schema::table('exams', function (Blueprint $table) {
            $table->dropColumn(['duration_mode', 'show_answers_after']);
        });

        Schema::dropIfExists('assignment_attachments');
    }
};
