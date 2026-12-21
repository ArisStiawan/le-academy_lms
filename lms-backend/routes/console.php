<?php

use App\Models\AiConversation;
use App\Models\AiSetting;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('ai:prune-conversations', function () {
    $days = AiSetting::query()->value('retention_days') ?? 90;
    $deleted = AiConversation::where('updated_at', '<', now()->subDays($days))->delete();
    $this->info("Deleted {$deleted} expired AI conversation(s) older than {$days} days.");
})->purpose('Prune AI conversations past configured retention days');

Schedule::command('ai:prune-conversations')->daily();
