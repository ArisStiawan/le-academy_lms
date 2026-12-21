<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiSetting extends Model
{
    protected $fillable = [
        'provider',
        'base_url',
        'chat_model',
        'embedding_model',
        'daily_quota_per_student',
        'retention_days',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'daily_quota_per_student' => 'integer',
            'retention_days' => 'integer',
        ];
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
