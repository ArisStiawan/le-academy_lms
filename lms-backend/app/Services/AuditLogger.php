<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;

class AuditLogger
{
    public static function log(
        ?User $user,
        string $action,
        ?string $entityType = null,
        ?int $entityId = null,
        array $metadata = []
    ): ActivityLog {
        return ActivityLog::create([
            'user_id' => $user?->id,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'metadata' => $metadata ?: null,
        ]);
    }
}
