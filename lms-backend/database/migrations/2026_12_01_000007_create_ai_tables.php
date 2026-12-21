<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_settings', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 50)->default('openai_compatible');
            $table->string('base_url')->nullable();
            $table->string('chat_model', 100)->default('gpt-4o-mini');
            $table->string('embedding_model', 100)->default('text-embedding-3-small');
            $table->unsignedInteger('daily_quota_per_student')->default(50);
            $table->unsignedInteger('retention_days')->default(90);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('ai_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('classroom_id')->nullable()->constrained('classrooms')->cascadeOnDelete();
            $table->string('title');
            $table->timestamps();

            $table->index(['user_id', 'classroom_id']);
        });

        Schema::create('ai_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
            $table->string('sender_type', 20); // user, assistant, system
            $table->longText('message');
            $table->json('references_json')->nullable();
            $table->string('model_name', 100)->nullable();
            $table->unsignedInteger('token_usage')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['conversation_id', 'created_at']);
        });

        Schema::create('knowledge_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('material_id')->constrained('materials')->cascadeOnDelete();
            $table->unsignedInteger('chunk_index')->default(0);
            $table->longText('chunk_content');
            $table->json('embedding_json')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['material_id', 'chunk_index']);
        });

        // Aktifkan pgvector jika tersedia pada PostgreSQL
        if (DB::getDriverName() === 'pgsql') {
            try {
                DB::statement('CREATE EXTENSION IF NOT EXISTS vector');
                DB::statement('ALTER TABLE knowledge_chunks ADD COLUMN embedding vector(1536)');
            } catch (\Throwable) {
                // Fallback ke embedding_json bila ekstensi pgvector belum terpasang di host lokal
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_chunks');
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
        Schema::dropIfExists('ai_settings');
    }
};
