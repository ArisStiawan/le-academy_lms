<?php

namespace Database\Seeders;

use App\Models\AiSetting;
use Illuminate\Database\Seeder;

class AiSettingSeeder extends Seeder
{
    public function run(): void
    {
        if (AiSetting::query()->exists()) {
            return;
        }

        AiSetting::create([
            'provider' => config('services.ai.provider', 'openai_compatible'),
            'base_url' => config('services.ai.base_url', 'https://api.openai.com/v1'),
            'chat_model' => config('services.ai.chat_model', 'gpt-4o-mini'),
            'embedding_model' => config('services.ai.embedding_model', 'text-embedding-3-small'),
            'daily_quota_per_student' => config('services.ai.daily_quota_per_student', 50),
            'retention_days' => config('services.ai.retention_days', 90),
        ]);
    }
}
