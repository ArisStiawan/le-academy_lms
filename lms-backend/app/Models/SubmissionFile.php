<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SubmissionFile extends Model
{
    const UPDATED_AT = null;

    protected $fillable = [
        'submission_id',
        'file_name',
        'storage_disk',
        'file_path',
        'mime_type',
        'file_size',
    ];

    protected $hidden = [
        'storage_disk',
        'file_path',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
        ];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }
}
