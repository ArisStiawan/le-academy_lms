<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Exam extends Model
{
    protected $fillable = [
        'classroom_id',
        'created_by',
        'title',
        'description',
        'start_at',
        'end_at',
        'duration_minutes',
        'duration_mode',
        'show_answers_after',
        'max_attempts',
        'max_score',
        'passing_score',
        'xp_reward',
        'is_required',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'duration_minutes' => 'integer',
            'duration_mode' => 'string',
            'show_answers_after' => 'boolean',
            'max_attempts' => 'integer',
            'max_score' => 'integer',
            'passing_score' => 'integer',
            'xp_reward' => 'integer',
            'is_required' => 'boolean',
        ];
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class)->orderBy('sort_order')->orderBy('id');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class);
    }
}
