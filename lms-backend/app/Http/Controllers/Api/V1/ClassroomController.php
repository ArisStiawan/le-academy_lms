<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\Invitation;
use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ClassroomController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Classroom::with(['creator:id,name', 'teachers:id,name,email'])
            ->withCount([
                'enrollments as active_students_count' => fn ($q) => $q->whereIn('status', ['active', 'completed']),
                'materials as published_materials_count' => fn ($q) => $q->where('is_published', true),
            ]);

        if ($user->hasRole('admin')) {
            // Admin sees all classrooms
        } elseif ($user->hasRole('guru')) {
            $query->whereHas('teachers', fn ($q) => $q->where('users.id', $user->id));
        } else {
            $query->whereHas('enrollments', fn ($q) => $q
                ->where('student_id', $user->id)
                ->whereIn('status', ['active', 'completed']));
        }

        $classrooms = $query
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->class_type, fn ($q) => $q->where('class_type', $request->class_type))
            ->latest()
            ->paginate(20);

        return response()->json([
            'message' => 'Daftar kelas berhasil diambil.',
            'data' => $classrooms,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasAnyRole(['admin', 'guru']), 403, 'Hanya Admin atau Guru yang dapat membuat kelas.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'class_type' => ['required', Rule::in(['regular', 'self_paced'])],
            'status' => ['sometimes', Rule::in(['draft', 'active', 'archived'])],
            'passing_score' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'teacher_ids' => ['sometimes', 'array'],
            'teacher_ids.*' => ['integer', 'exists:users,id'],
        ]);

        $classroom = Classroom::create([
            'created_by' => $user->id,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'class_code' => Classroom::generateUniqueCode(),
            'class_type' => $validated['class_type'],
            'status' => $validated['status'] ?? 'active',
            'passing_score' => $validated['passing_score'] ?? 70,
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
        ]);

        if ($user->hasRole('guru')) {
            $classroom->teachers()->syncWithoutDetaching([$user->id]);
        }

        if (! empty($validated['teacher_ids'])) {
            $validTeachers = User::role('guru')
                ->whereIn('id', $validated['teacher_ids'])
                ->pluck('id')
                ->all();
            if ($validTeachers) {
                $classroom->teachers()->syncWithoutDetaching($validTeachers);
            }
        }

        AuditLogger::log($user, 'classroom.created', 'classroom', $classroom->id);

        return response()->json([
            'message' => 'Kelas berhasil dibuat.',
            'data' => $classroom->load(['creator:id,name', 'teachers:id,name,email']),
        ], 201);
    }

    public function show(Request $request, Classroom $classroom): JsonResponse
    {
        abort_unless($classroom->canAccess($request->user()), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        return response()->json([
            'message' => 'Detail kelas berhasil diambil.',
            'data' => $classroom->load(['creator:id,name', 'teachers:id,name,email'])
                ->loadCount([
                    'enrollments as active_students_count' => fn ($q) => $q->whereIn('status', ['active', 'completed']),
                    'materials as published_materials_count' => fn ($q) => $q->where('is_published', true),
                ]),
        ]);
    }

    public function update(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak mengubah kelas ini.');

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'class_type' => ['sometimes', Rule::in(['regular', 'self_paced'])],
            'status' => ['sometimes', Rule::in(['draft', 'active', 'archived'])],
            'passing_score' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'regenerate_code' => ['sometimes', 'boolean'],
        ]);

        $updates = array_intersect_key($validated, array_flip([
            'name', 'description', 'class_type', 'status', 'passing_score', 'start_date', 'end_date',
        ]));

        if (! empty($validated['regenerate_code'])) {
            $updates['class_code'] = Classroom::generateUniqueCode();
        }

        $classroom->update($updates);

        AuditLogger::log($user, 'classroom.updated', 'classroom', $classroom->id);

        return response()->json([
            'message' => 'Kelas berhasil diperbarui.',
            'data' => $classroom->fresh()->load(['creator:id,name', 'teachers:id,name,email']),
        ]);
    }

    public function destroy(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak menghapus kelas ini.');

        $id = $classroom->id;
        $classroom->delete();

        AuditLogger::log($user, 'classroom.deleted', 'classroom', $id);

        return response()->json([
            'message' => 'Kelas berhasil dihapus.',
        ]);
    }

    public function assignTeacher(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $user->hasRole('admin') || ($user->hasRole('guru') && (int) $classroom->created_by === (int) $user->id),
            403,
            'Hanya Admin atau pembuat kelas yang berhak menetapkan Guru.'
        );

        $validated = $request->validate([
            'teacher_id' => ['required', 'integer', 'exists:users,id'],
        ]);

        $teacher = User::findOrFail($validated['teacher_id']);
        abort_unless($teacher->hasRole('guru'), 422, 'Pengguna yang dipilih harus memiliki role guru.');

        $classroom->teachers()->syncWithoutDetaching([$teacher->id]);

        Notification::create([
            'user_id' => $teacher->id,
            'title' => 'Penugasan Kelas Baru',
            'message' => "Anda ditugaskan sebagai Guru di kelas {$classroom->name}.",
            'type' => 'classroom',
            'data' => ['classroom_id' => $classroom->id],
        ]);

        AuditLogger::log($user, 'classroom.teacher_assigned', 'classroom', $classroom->id, [
            'teacher_id' => $teacher->id,
        ]);

        return response()->json([
            'message' => 'Guru berhasil ditetapkan ke kelas.',
            'data' => $classroom->teachers()->select('users.id', 'users.name', 'users.email')->get(),
        ]);
    }

    public function removeTeacher(Request $request, Classroom $classroom, User $teacher): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $user->hasRole('admin') || ($user->hasRole('guru') && (int) $classroom->created_by === (int) $user->id),
            403,
            'Hanya Admin atau pembuat kelas yang berhak melepas Guru.'
        );

        $classroom->teachers()->detach($teacher->id);

        AuditLogger::log($user, 'classroom.teacher_removed', 'classroom', $classroom->id, [
            'teacher_id' => $teacher->id,
        ]);

        return response()->json([
            'message' => 'Guru berhasil dilepas dari kelas.',
        ]);
    }

    public function students(Request $request, Classroom $classroom): JsonResponse
    {
        abort_unless($classroom->canManage($request->user()), 403, 'Hanya Admin atau Guru kelas yang dapat melihat daftar siswa.');

        $enrollments = ClassEnrollment::with('student:id,name,email,is_active')
            ->where('classroom_id', $classroom->id)
            ->latest('joined_at')
            ->paginate(30);

        return response()->json([
            'message' => 'Daftar siswa kelas berhasil diambil.',
            'data' => $enrollments,
        ]);
    }

    public function join(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa'), 403, 'Hanya Siswa yang dapat bergabung ke kelas.');

        $validated = $request->validate([
            'class_code' => ['required', 'string', 'max:16'],
        ]);

        $classroom = Classroom::where('class_code', strtoupper(trim($validated['class_code'])))
            ->where('status', 'active')
            ->first();

        if (! $classroom) {
            return response()->json(['message' => 'Kode kelas tidak ditemukan atau kelas tidak aktif.'], 404);
        }

        $enrollment = ClassEnrollment::updateOrCreate(
            ['classroom_id' => $classroom->id, 'student_id' => $user->id],
            ['status' => 'active', 'joined_at' => now()]
        );

        AuditLogger::log($user, 'classroom.joined', 'classroom', $classroom->id);

        return response()->json([
            'message' => 'Berhasil bergabung ke kelas.',
            'data' => $enrollment->load('classroom:id,name,class_code,class_type'),
        ], 201);
    }

    public function invite(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak membuat undangan kelas.');

        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'expires_in_days' => ['sometimes', 'integer', 'min:1', 'max:30'],
        ]);

        $invitation = Invitation::create([
            'classroom_id' => $classroom->id,
            'email' => strtolower($validated['email']),
            'token' => Str::random(40),
            'expires_at' => now()->addDays($validated['expires_in_days'] ?? 7),
            'status' => 'pending',
        ]);

        $invitedUser = User::where('email', $invitation->email)->first();
        if ($invitedUser) {
            Notification::create([
                'user_id' => $invitedUser->id,
                'title' => 'Undangan Kelas',
                'message' => "Anda diundang bergabung ke kelas {$classroom->name}.",
                'type' => 'invitation',
                'data' => ['classroom_id' => $classroom->id, 'token' => $invitation->token],
            ]);
        }

        return response()->json([
            'message' => 'Undangan berhasil dibuat.',
            'data' => $invitation,
        ], 201);
    }

    public function showInvitation(string $token): JsonResponse
    {
        $invitation = Invitation::with('classroom:id,name,description,class_type,status')
            ->where('token', $token)
            ->firstOrFail();

        return response()->json([
            'message' => 'Detail undangan berhasil diambil.',
            'data' => $invitation,
        ]);
    }

    public function acceptInvitation(Request $request, string $token): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa'), 403, 'Hanya Siswa yang dapat menerima undangan kelas.');

        $invitation = Invitation::with('classroom')->where('token', $token)->firstOrFail();

        if ($invitation->status !== 'pending' || $invitation->expires_at->isPast()) {
            return response()->json(['message' => 'Undangan sudah tidak berlaku.'], 422);
        }

        if (strtolower($user->email) !== strtolower($invitation->email)) {
            return response()->json(['message' => 'Email akun tidak sesuai dengan undangan.'], 403);
        }

        if ($invitation->classroom->status !== 'active') {
            return response()->json(['message' => 'Kelas sudah tidak aktif.'], 422);
        }

        $enrollment = ClassEnrollment::updateOrCreate(
            ['classroom_id' => $invitation->classroom_id, 'student_id' => $user->id],
            ['status' => 'active', 'joined_at' => now()]
        );

        $invitation->update(['status' => 'accepted']);

        AuditLogger::log($user, 'classroom.invitation_accepted', 'classroom', $invitation->classroom_id);

        return response()->json([
            'message' => 'Undangan diterima dan berhasil bergabung ke kelas.',
            'data' => $enrollment->load('classroom:id,name,class_code,class_type'),
        ]);
    }
}
