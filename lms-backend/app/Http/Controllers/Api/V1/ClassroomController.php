<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\ExamAttempt;
use App\Models\Invitation;
use App\Models\LearningProgress;
use App\Models\Notification;
use App\Models\Submission;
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

    /**
     * Detail pembelajaran satu siswa dalam kelas untuk kebutuhan review Guru.
     */
    public function studentDetail(Request $request, Classroom $classroom, int $student): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat melihat detail siswa.');

        $enrollment = ClassEnrollment::with('student:id,name,email,is_active')
            ->where('classroom_id', $classroom->id)
            ->where('student_id', $student)
            ->first();

        if (! $enrollment || ! $enrollment->student) {
            abort(404, 'Siswa tidak terdaftar di kelas ini.');
        }

        $studentUser = $enrollment->student;

        // 1. Materi
        $materials = $classroom->materials()
            ->where('is_published', true)
            ->orderBy('sort_order')
            ->get(['id', 'title']);

        $progressMap = LearningProgress::where('enrollment_id', $enrollment->id)
            ->where('status', 'completed')
            ->pluck('material_id')
            ->flip();

        $materialItems = $materials->map(fn ($m) => [
            'id' => $m->id,
            'title' => $m->title,
            'completed' => $progressMap->has($m->id),
        ]);

        $totalMaterials = $materials->count();
        $completedMaterials = $materialItems->where('completed', true)->count();

        // 2. Tugas (hanya yang bukan draft)
        $assignments = $classroom->assignments()
            ->where('status', '!=', 'draft')
            ->orderBy('id')
            ->get(['id', 'title', 'due_at', 'max_score', 'is_required', 'status']);

        $submissions = Submission::with('grade')
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->where('student_id', $studentUser->id)
            ->get()
            ->keyBy('assignment_id');

        $assignmentItems = $assignments->map(function ($a) use ($submissions) {
            $sub = $submissions->get($a->id);
            $grade = $sub?->grade;

            return [
                'assignment_id' => $a->id,
                'title' => $a->title,
                'due_at' => $a->due_at?->toISOString(),
                'max_score' => $a->max_score,
                'is_required' => $a->is_required,
                'submission_id' => $sub?->id,
                'status' => $sub ? $sub->status : 'not_submitted',
                'submitted_at' => $sub?->submitted_at?->toISOString(),
                'score' => $grade && $grade->status === 'published' ? (float) $grade->score : null,
                'grade_status' => $grade?->status,
                'feedback' => $grade && $grade->status === 'published' ? $grade->feedback : null,
            ];
        });

        $gradedAssignments = $assignmentItems->whereNotNull('score');

        // 3. Ujian (hanya yang bukan draft)
        $exams = $classroom->exams()
            ->where('status', '!=', 'draft')
            ->orderBy('id')
            ->get(['id', 'title', 'duration_minutes', 'max_score', 'passing_score', 'is_required', 'status']);

        $attempts = ExamAttempt::whereIn('exam_id', $exams->pluck('id'))
            ->where('student_id', $studentUser->id)
            ->latest('id')
            ->get()
            ->groupBy('exam_id');

        $examItems = $exams->map(function ($ex) use ($attempts, $classroom) {
            $list = $attempts->get($ex->id, collect());
            $best = $list->firstWhere('status', 'graded');
            $latest = $list->first();
            $passing = $ex->passing_score ?? $classroom->passing_score;

            return [
                'exam_id' => $ex->id,
                'title' => $ex->title,
                'max_score' => $ex->max_score,
                'passing_score' => $passing,
                'is_required' => $ex->is_required,
                'attempts_count' => $list->count(),
                'latest_attempt_id' => $latest?->id,
                'latest_status' => $latest?->status,
                'best_score' => $best ? (float) $best->total_score : null,
                'passed' => $best ? (($best->total_score / max(1, $ex->max_score)) * 100) >= $passing : false,
            ];
        });

        // 4. Ringkasan nilai (rata-rata persen tugas & ujian yang sudah bernilai)
        $scorePercents = collect();
        foreach ($assignmentItems as $item) {
            if ($item['score'] !== null) {
                $scorePercents->push(($item['score'] / max(1, $item['max_score'])) * 100);
            }
        }
        foreach ($examItems as $item) {
            if ($item['best_score'] !== null) {
                $scorePercents->push(($item['best_score'] / max(1, $item['max_score'])) * 100);
            }
        }

        $certificate = Certificate::where('enrollment_id', $enrollment->id)->first();

        return response()->json([
            'message' => 'Detail siswa berhasil diambil.',
            'data' => [
                'student' => [
                    'id' => $studentUser->id,
                    'name' => $studentUser->name,
                    'email' => $studentUser->email,
                    'is_active' => $studentUser->is_active,
                ],
                'enrollment' => [
                    'id' => $enrollment->id,
                    'status' => $enrollment->status,
                    'joined_at' => $enrollment->joined_at?->toISOString(),
                    'completed_at' => $enrollment->completed_at?->toISOString(),
                ],
                'summary' => [
                    'total_materials' => $totalMaterials,
                    'completed_materials' => $completedMaterials,
                    'material_progress_pct' => $totalMaterials > 0
                        ? (int) round(($completedMaterials / $totalMaterials) * 100)
                        : 0,
                    'total_assignments' => $assignmentItems->count(),
                    'submitted_assignments' => $assignmentItems->whereNotNull('submission_id')->count(),
                    'total_exams' => $examItems->count(),
                    'completed_exams' => $examItems->where('attempts_count', '>', 0)->count(),
                    'average_score' => $scorePercents->isNotEmpty()
                        ? round($scorePercents->avg(), 1)
                        : null,
                    'passing_score' => $classroom->passing_score,
                ],
                'materials' => $materialItems->values(),
                'assignments' => $assignmentItems->values(),
                'exams' => $examItems->values(),
                'certificate' => $certificate ? [
                    'status' => $certificate->status,
                    'certificate_number' => $certificate->certificate_number,
                ] : null,
            ],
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

        // Perbarui notifikasi undangan milik siswa ini agar tidak lagi bisa diterima ulang.
        $this->resolveInvitationNotifications($user->id, $invitation->token, [
            'title' => 'Undangan Kelas Diterima',
            'message' => "Anda telah bergabung ke kelas {$invitation->classroom->name}.",
        ]);

        AuditLogger::log($user, 'classroom.invitation_accepted', 'classroom', $invitation->classroom_id);

        return response()->json([
            'message' => 'Undangan diterima dan berhasil bergabung ke kelas.',
            'data' => $enrollment->load('classroom:id,name,class_code,class_type'),
        ]);
    }

    public function declineInvitation(Request $request, string $token): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa'), 403, 'Hanya Siswa yang dapat menolak undangan kelas.');

        $invitation = Invitation::with('classroom')->where('token', $token)->firstOrFail();

        if (strtolower($user->email) !== strtolower($invitation->email)) {
            return response()->json(['message' => 'Email akun tidak sesuai dengan undangan.'], 403);
        }

        if ($invitation->status !== 'pending' || $invitation->expires_at->isPast()) {
            return response()->json(['message' => 'Undangan sudah tidak berlaku.'], 422);
        }

        $invitation->update(['status' => 'declined']);

        $this->resolveInvitationNotifications($user->id, $invitation->token, [
            'title' => 'Undangan Kelas Ditolak',
            'message' => "Anda menolak undangan bergabung ke kelas {$invitation->classroom->name}.",
        ]);

        AuditLogger::log($user, 'classroom.invitation_declined', 'classroom', $invitation->classroom_id);

        return response()->json([
            'message' => 'Undangan ditolak.',
            'data' => $invitation,
        ]);
    }

    /**
     * Tandai notifikasi undangan milik siswa sebagai sudah ditangani.
     */
    private function resolveInvitationNotifications(int $userId, string $token, array $content): void
    {
        $notifs = Notification::where('user_id', $userId)
            ->where('type', 'invitation')
            ->where('data->token', $token)
            ->get();

        foreach ($notifs as $notif) {
            $notif->update([
                'title' => $content['title'],
                'message' => $content['message'],
                'is_read' => true,
            ]);
        }
    }
}
