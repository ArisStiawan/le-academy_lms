<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\Schedule;
use App\Services\AuditLogger;
use App\Services\ZoomMeetingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ScheduleController extends Controller
{
    public function __construct(
        private ZoomMeetingService $zoom,
    ) {}

    public function index(Request $request, Classroom $classroom): JsonResponse
    {
        abort_unless($classroom->canAccess($request->user()), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        $schedules = $classroom->schedules()
            ->with('creator:id,name')
            ->orderBy('start_at')
            ->get();

        return response()->json([
            'message' => 'Daftar jadwal kelas berhasil diambil.',
            'data' => $schedules,
        ]);
    }

    public function mySchedules(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Schedule::with(['classroom:id,name,class_code', 'creator:id,name'])
            ->orderBy('start_at');

        if ($user->hasRole('admin')) {
            // Admin sees all
        } elseif ($user->hasRole('guru')) {
            $query->whereHas('classroom.teachers', fn ($q) => $q->where('users.id', $user->id));
        } else {
            $query->whereHas('classroom.enrollments', fn ($q) => $q
                ->where('student_id', $user->id)
                ->whereIn('status', ['active', 'completed']));
        }

        return response()->json([
            'message' => 'Jadwal pembelajaran berhasil diambil.',
            'data' => $query->paginate(20),
        ]);
    }

    public function store(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat membuat jadwal.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'start_at' => ['required', 'date'],
            'end_at' => ['required', 'date', 'after:start_at'],
            'meeting_provider' => ['sometimes', Rule::in(['zoom', 'google_meet', 'other'])],
            'meeting_url' => ['nullable', 'url', 'max:1000'],
            'auto_create_zoom' => ['sometimes', 'boolean'],
        ]);

        $provider = $validated['meeting_provider'] ?? 'zoom';
        $meetingUrl = $validated['meeting_url'] ?? null;

        if (! $meetingUrl && $provider === 'zoom' && ! empty($validated['auto_create_zoom'])) {
            $start = \Carbon\Carbon::parse($validated['start_at']);
            $end = \Carbon\Carbon::parse($validated['end_at']);
            $meetingUrl = $this->zoom->createMeeting(
                $validated['title'],
                $start->toIso8601String(),
                (int) $start->diffInMinutes($end)
            );
        }

        $schedule = Schedule::create([
            'classroom_id' => $classroom->id,
            'created_by' => $user->id,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'start_at' => $validated['start_at'],
            'end_at' => $validated['end_at'],
            'meeting_provider' => $provider,
            'meeting_url' => $meetingUrl,
        ]);

        AuditLogger::log($user, 'schedule.created', 'schedule', $schedule->id);

        return response()->json([
            'message' => 'Jadwal berhasil dibuat.',
            'data' => $schedule->load('creator:id,name'),
        ], 201);
    }

    public function update(Request $request, Schedule $schedule): JsonResponse
    {
        $user = $request->user();
        abort_unless($schedule->classroom->canManage($user), 403, 'Kamu tidak berhak mengubah jadwal ini.');

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'start_at' => ['sometimes', 'date'],
            'end_at' => ['sometimes', 'date', 'after:start_at'],
            'meeting_provider' => ['sometimes', Rule::in(['zoom', 'google_meet', 'other'])],
            'meeting_url' => ['nullable', 'url', 'max:1000'],
        ]);

        $schedule->update($validated);
        AuditLogger::log($user, 'schedule.updated', 'schedule', $schedule->id);

        return response()->json([
            'message' => 'Jadwal berhasil diperbarui.',
            'data' => $schedule->fresh(),
        ]);
    }

    public function destroy(Request $request, Schedule $schedule): JsonResponse
    {
        $user = $request->user();
        abort_unless($schedule->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus jadwal ini.');

        $id = $schedule->id;
        $schedule->delete();
        AuditLogger::log($user, 'schedule.deleted', 'schedule', $id);

        return response()->json(['message' => 'Jadwal berhasil dihapus.']);
    }
}
