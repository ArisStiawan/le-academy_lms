<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\AssignmentAttachment;
use App\Models\Classroom;
use App\Models\Grade;
use App\Models\Notification;
use App\Models\Submission;
use App\Models\SubmissionFile;
use App\Services\AuditLogger;
use App\Services\GamificationService;
use App\Services\PrivateStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AssignmentController extends Controller
{
    public function __construct(
        private PrivateStorageService $storage,
        private GamificationService $gamification,
    ) {}

    public function index(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        $isManager = $classroom->canManage($user);

        $assignments = $classroom->assignments()
            ->with('creator:id,name', 'attachments')
            ->when(! $isManager, fn ($q) => $q->where('status', '!=', 'draft'))
            ->latest('id')
            ->get();

        if (! $isManager) {
            $submissions = Submission::with('files', 'grade')
                ->whereIn('assignment_id', $assignments->pluck('id'))
                ->where('student_id', $user->id)
                ->get()
                ->keyBy('assignment_id');

            $assignments->each(function ($assignment) use ($submissions) {
                $sub = $submissions->get($assignment->id);
                if ($sub && $sub->grade) {
                    if ($sub->grade->status !== 'published') {
                        $sub->setRelation('grade', null);
                    } else {
                        $sub->grade->makeHidden(['ai_suggested_score', 'ai_feedback']);
                    }
                }
                $assignment->setAttribute('my_submission', $sub);
            });
        }

        return response()->json([
            'message' => 'Daftar tugas berhasil diambil.',
            'data' => $assignments,
        ]);
    }

    public function store(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat membuat tugas.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:10000'],
            'due_at' => ['nullable', 'date'],
            'max_score' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'is_required' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'closed'])],
            'files' => ['sometimes', 'array', 'max:5'],
            'files.*' => ['file', 'max:20480', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,md,png,jpg,jpeg,zip'],
        ]);

        $assignment = Assignment::create([
            'classroom_id' => $classroom->id,
            'created_by' => $user->id,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'due_at' => $validated['due_at'] ?? null,
            'max_score' => $validated['max_score'] ?? 100,
            'xp_reward' => $validated['xp_reward'] ?? 25,
            'is_required' => $validated['is_required'] ?? true,
            'status' => $validated['status'] ?? 'published',
        ]);

        if ($request->hasFile('files')) {
            foreach ($request->file('files') as $file) {
                $stored = $this->storage->store($file, "classrooms/{$classroom->id}/assignments/{$assignment->id}");
                $assignment->attachments()->create($stored);
            }
        }

        AuditLogger::log($user, 'assignment.created', 'assignment', $assignment->id);

        return response()->json([
            'message' => 'Tugas berhasil dibuat.',
            'data' => $assignment->load('creator:id,name', 'attachments'),
        ], 201);
    }

    public function show(Request $request, Assignment $assignment): JsonResponse
    {
        $user = $request->user();
        $classroom = $assignment->classroom;
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke tugas ini.');

        $isManager = $classroom->canManage($user);
        if (! $isManager && $assignment->status === 'draft') {
            abort(404, 'Tugas belum dipublikasikan.');
        }

        $assignment->load('creator:id,name', 'classroom:id,name,passing_score', 'attachments');

        if (! $isManager) {
            $sub = Submission::with('files', 'grade')
                ->where('assignment_id', $assignment->id)
                ->where('student_id', $user->id)
                ->first();

            if ($sub && $sub->grade) {
                if ($sub->grade->status !== 'published') {
                    $sub->setRelation('grade', null);
                } else {
                    $sub->grade->makeHidden(['ai_suggested_score', 'ai_feedback']);
                }
            }
            $assignment->setAttribute('my_submission', $sub);
        }

        return response()->json([
            'message' => 'Detail tugas berhasil diambil.',
            'data' => $assignment,
        ]);
    }

    public function update(Request $request, Assignment $assignment): JsonResponse
    {
        $user = $request->user();
        abort_unless($assignment->classroom->canManage($user), 403, 'Kamu tidak berhak mengubah tugas ini.');

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:10000'],
            'due_at' => ['nullable', 'date'],
            'max_score' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'is_required' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'closed'])],
            'files' => ['sometimes', 'array', 'max:5'],
            'files.*' => ['file', 'max:20480', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,md,png,jpg,jpeg,zip'],
        ]);

        $assignment->update(array_intersect_key($validated, array_flip([
            'title', 'description', 'due_at', 'max_score', 'xp_reward', 'is_required', 'status',
        ])));

        if ($request->hasFile('files')) {
            $room = 5 - $assignment->attachments()->count();
            if ($room < 1) {
                return response()->json(['message' => 'Maksimal 5 lampiran per tugas.'], 422);
            }
            foreach (array_slice($request->file('files'), 0, $room) as $file) {
                $stored = $this->storage->store($file, "classrooms/{$assignment->classroom_id}/assignments/{$assignment->id}");
                $assignment->attachments()->create($stored);
            }
        }

        AuditLogger::log($user, 'assignment.updated', 'assignment', $assignment->id);

        return response()->json([
            'message' => 'Tugas berhasil diperbarui.',
            'data' => $assignment->fresh()->load('attachments'),
        ]);
    }

    public function destroyAttachment(Request $request, AssignmentAttachment $attachment): JsonResponse
    {
        $assignment = $attachment->assignment;
        abort_unless($assignment->classroom->canManage($request->user()), 403, 'Kamu tidak berhak mengubah tugas ini.');

        $this->storage->delete($attachment->storage_disk, $attachment->file_path);
        $assignmentId = $assignment->id;
        $attachmentId = $attachment->id;
        $attachment->delete();

        AuditLogger::log($request->user(), 'assignment.attachment_deleted', 'assignment_attachment', $attachmentId, [
            'assignment_id' => $assignmentId,
        ]);

        return response()->json(['message' => 'Lampiran tugas berhasil dihapus.']);
    }

    public function downloadAttachment(Request $request, AssignmentAttachment $attachment): StreamedResponse
    {
        $assignment = $attachment->assignment;
        $classroom = $assignment->classroom;
        $user = $request->user();

        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke lampiran tugas ini.');
        if (! $classroom->canManage($user) && $assignment->status === 'draft') {
            abort(404, 'Tugas belum dipublikasikan.');
        }

        return $this->storage->download($attachment->storage_disk, $attachment->file_path, $attachment->file_name);
    }

    public function destroy(Request $request, Assignment $assignment): JsonResponse
    {
        $user = $request->user();
        abort_unless($assignment->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus tugas ini.');

        foreach ($assignment->attachments()->get() as $attachment) {
            $this->storage->delete($attachment->storage_disk, $attachment->file_path);
        }

        foreach ($assignment->submissions()->with('files')->get() as $sub) {
            foreach ($sub->files as $file) {
                $this->storage->delete($file->storage_disk, $file->file_path);
            }
        }

        $id = $assignment->id;
        $assignment->delete();
        AuditLogger::log($user, 'assignment.deleted', 'assignment', $id);

        return response()->json(['message' => 'Tugas berhasil dihapus.']);
    }

    public function submit(Request $request, Assignment $assignment): JsonResponse
    {
        $user = $request->user();
        $classroom = $assignment->classroom;
        abort_unless($user->hasRole('siswa') && $classroom->hasActiveStudent($user), 403, 'Kamu tidak terdaftar di kelas ini.');
        abort_unless($assignment->status === 'published', 422, 'Tugas sudah ditutup atau belum dipublikasikan.');

        $validated = $request->validate([
            'submission_text' => ['nullable', 'string', 'max:20000'],
            'files' => ['sometimes', 'array', 'max:5'],
            'files.*' => ['file', 'max:20480', 'mimes:pdf,doc,docx,txt,md,png,jpg,jpeg,zip'],
        ]);

        if (empty($validated['submission_text']) && ! $request->hasFile('files')) {
            return response()->json(['message' => 'Jawaban teks atau file wajib diisi.'], 422);
        }

        $isLate = $assignment->due_at && now()->gt($assignment->due_at);

        $submission = Submission::updateOrCreate(
            ['assignment_id' => $assignment->id, 'student_id' => $user->id],
            [
                'submission_text' => $validated['submission_text'] ?? null,
                'submitted_at' => now(),
                'status' => $isLate ? 'late' : 'submitted',
            ]
        );

        if ($request->hasFile('files')) {
            foreach ($request->file('files') as $file) {
                $stored = $this->storage->store($file, "classrooms/{$classroom->id}/submissions/{$submission->id}");
                $submission->files()->create($stored);
            }
        }

        AuditLogger::log($user, 'assignment.submitted', 'submission', $submission->id);

        return response()->json([
            'message' => 'Tugas berhasil dikumpulkan.',
            'data' => $submission->load('files'),
        ], 201);
    }

    public function submissions(Request $request, Assignment $assignment): JsonResponse
    {
        abort_unless($assignment->classroom->canManage($request->user()), 403, 'Hanya Admin atau Guru kelas yang dapat melihat pengumpulan.');

        $submissions = Submission::with(['student:id,name,email', 'files', 'grade'])
            ->where('assignment_id', $assignment->id)
            ->latest('submitted_at')
            ->paginate(30);

        return response()->json([
            'message' => 'Daftar pengumpulan tugas berhasil diambil.',
            'data' => $submissions,
        ]);
    }

    public function grade(Request $request, Submission $submission): JsonResponse
    {
        $user = $request->user();
        $assignment = $submission->assignment;
        $classroom = $assignment->classroom;
        abort_unless($classroom->canManage($user), 403, 'Kamu tidak berhak menilai tugas ini.');

        $validated = $request->validate([
            'score' => ['required', 'numeric', 'min:0', 'max:'.$assignment->max_score],
            'feedback' => ['nullable', 'string', 'max:5000'],
            'grading_type' => ['sometimes', Rule::in(['manual', 'ai_assisted'])],
        ]);

        $grade = DB::transaction(function () use ($submission, $user, $validated, $assignment, $classroom) {
            $grade = Grade::updateOrCreate(
                ['submission_id' => $submission->id],
                [
                    'graded_by' => $user->id,
                    'score' => $validated['score'],
                    'feedback' => $validated['feedback'] ?? null,
                    'status' => 'published',
                    'grading_type' => $validated['grading_type'] ?? 'manual',
                    'graded_at' => now(),
                ]
            );

            $submission->update(['status' => 'graded']);

            $pct = ($validated['score'] / max(1, $assignment->max_score)) * 100;
            if ($pct >= $classroom->passing_score && $assignment->xp_reward > 0) {
                $this->gamification->awardXp(
                    $submission->student,
                    $assignment->xp_reward,
                    'assignment_graded',
                    $submission->id,
                    $classroom->id
                );
            }

            Notification::create([
                'user_id' => $submission->student_id,
                'title' => 'Nilai Tugas Dipublikasikan',
                'message' => "Tugas \"{$assignment->title}\" telah dinilai: {$validated['score']}/{$assignment->max_score}.",
                'type' => 'grade',
                'data' => ['assignment_id' => $assignment->id, 'submission_id' => $submission->id],
            ]);

            return $grade;
        });

        AuditLogger::log($user, 'assignment.graded', 'submission', $submission->id, [
            'score' => $validated['score'],
        ]);

        return response()->json([
            'message' => 'Nilai tugas berhasil disimpan dan dipublikasikan.',
            'data' => $grade->load('grader:id,name'),
        ]);
    }

    public function downloadSubmissionFile(Request $request, SubmissionFile $file): StreamedResponse
    {
        $submission = $file->submission;
        $classroom = $submission->assignment->classroom;
        $user = $request->user();

        $isOwner = (int) $submission->student_id === (int) $user->id;
        abort_unless($isOwner || $classroom->canManage($user), 403, 'Kamu tidak memiliki akses ke file pengumpulan ini.');

        return $this->storage->download($file->storage_disk, $file->file_path, $file->file_name);
    }
}
