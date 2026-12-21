<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Material extends Model
{
    protected $fillable = [
        'classroom_id',
        'created_by',
        'title',
        'description',
        'content_type',
        'content_body',
        'content_url',
        'xp_reward',
        'sort_order',
        'is_published',
    ];

    protected function casts(): array
    {
        return [
            'xp_reward' => 'integer',
            'sort_order' => 'integer',
            'is_published' => 'boolean',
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

    public function attachments(): HasMany
    {
        return $this->hasMany(MaterialAttachment::class);
    }

    public function progressRecords(): HasMany
    {
        return $this->hasMany(LearningProgress::class);
    }

    public function knowledgeChunks(): HasMany
    {
        return $this->hasMany(KnowledgeChunk::class);
    }
}
