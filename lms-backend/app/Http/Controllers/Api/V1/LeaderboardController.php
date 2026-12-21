<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\User;
use App\Models\UserLevel;
use App\Models\XpLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LeaderboardController extends Controller
{
    public function myGamification(Request $request): JsonResponse
    {
        $user = $request->user();
        $userLevel = UserLevel::with('level')->where('user_id', $user->id)->first();
        $recentLogs = XpLog::with('classroom:id,name')
            ->where('user_id', $user->id)
            ->latest('id')
            ->limit(20)
            ->get();

        return response()->json([
            'message' => 'Data gamifikasi berhasil diambil.',
            'data' => [
                'total_xp' => $userLevel?->total_xp ?? 0,
                'level' => $userLevel?->level,
                'recent_xp_logs' => $recentLogs,
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $limit = min(max((int) $request->input('limit', 20), 1), 100);
        $classroomId = $request->integer('classroom_id');

        if ($classroomId) {
            $classroom = Classroom::findOrFail($classroomId);
            abort_unless($classroom->canAccess($request->user()), 403, 'Kamu tidak memiliki akses ke kelas ini.');

            $rows = XpLog::select('xp_logs.user_id', DB::raw('SUM(xp_logs.points) as total_xp'))
                ->where('xp_logs.classroom_id', $classroomId)
                ->groupBy('xp_logs.user_id')
                ->orderByDesc('total_xp')
                ->limit($limit)
                ->get();

            $users = User::with('userLevel.level')
                ->whereIn('id', $rows->pluck('user_id'))
                ->get()
                ->keyBy('id');

            $leaderboard = $rows->values()->map(function ($row, $index) use ($users) {
                $user = $users->get($row->user_id);

                return [
                    'rank' => $index + 1,
                    'user' => ['id' => $row->user_id, 'name' => $user?->name],
                    'total_xp' => (int) $row->total_xp,
                    'level' => $user?->userLevel?->level?->name ?? 'Pemula',
                ];
            });

            return response()->json([
                'message' => 'Leaderboard kelas berhasil diambil.',
                'data' => $leaderboard,
            ]);
        }

        $rows = UserLevel::with(['user:id,name', 'level:id,name,min_xp'])
            ->whereHas('user', fn ($q) => $q->where('is_active', true))
            ->orderByDesc('total_xp')
            ->limit($limit)
            ->get()
            ->values()
            ->map(fn ($ul, $index) => [
                'rank' => $index + 1,
                'user' => ['id' => $ul->user_id, 'name' => $ul->user?->name],
                'total_xp' => $ul->total_xp,
                'level' => $ul->level?->name ?? 'Pemula',
            ]);

        return response()->json([
            'message' => 'Leaderboard global berhasil diambil.',
            'data' => $rows,
        ]);
    }
}
