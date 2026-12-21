<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless(
            $request->user()->hasRole('admin'),
            403,
            'Hanya Admin yang berhak melihat audit log.'
        );

        $logs = ActivityLog::with('user:id,name,email')
            ->when($request->action, fn ($q) => $q->where('action', $request->action))
            ->when($request->user_id, fn ($q) => $q->where('user_id', $request->user_id))
            ->latest('id')
            ->paginate(30);

        return response()->json([
            'message' => 'Audit log berhasil diambil.',
            'data' => $logs,
        ]);
    }
}
