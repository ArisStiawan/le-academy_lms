<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiMessage extends Model
{
    const UPDATED_AT = null;

    protected $fillable = [
        'conversation_id',
        'sender_type',
        'message',
        'references_json',
        'model_name',
        'token_usage',
    ];

    protected function casts(): array
    {
        return [
            'references_json' => 'array',
            'token_usage' => 'integer',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(AiConversation::class, 'conversation_id');
    }
}
