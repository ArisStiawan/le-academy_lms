<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AssignmentAttachment extends Model
{
    const UPDATED_AT = null;

    protected $fillable = [
        'assignment_id',
        'file_name',
        'storage_disk',
        'file_path',
        'mime_type',
        'file_size',
    ];

    protected $hidden = [
        'file_path',
        'storage_disk',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
        ];
    }

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class);
    }
}
