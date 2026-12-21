<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\IndexMaterialForRagJob;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\LearningProgress;
use App\Models\Material;
use App\Models\MaterialAttachment;
use App\Services\AuditLogger;
use App\Services\GamificationService;
use App\Services\PrivateStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MaterialController extends Controller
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

        $materials = $classroom->materials()
            ->with(['creator:id,name', 'attachments'])
            ->when(! $isManager, fn ($q) => $q->where('is_published', true))
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        if (! $isManager) {
            $enrollment = ClassEnrollment::where('classroom_id', $classroom->id)
                ->where('student_id', $user->id)
                ->first();

            $progressMap = $enrollment
                ? LearningProgress::where('enrollment_id', $enrollment->id)->get()->keyBy('material_id')
                : collect();

            $materials->each(function ($material) use ($progressMap) {
                $material->setAttribute('my_progress', $progressMap->get($material->id));
            });
        }

        return response()->json([
            'message' => 'Daftar materi berhasil diambil.',
            'data' => $materials,
        ]);
    }

    public function store(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat membuat materi.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'content_type' => ['required', Rule::in(['document', 'video', 'link', 'text'])],
            'content_body' => ['nullable', 'string'],
            'content_url' => ['nullable', 'url', 'max:1000'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:500'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_published' => ['sometimes', 'boolean'],
            'files' => ['sometimes', 'array', 'max:5'],
            'files.*' => ['file', 'max:20480', 'mimes:pdf,doc,docx,ppt,pptx,txt,md,png,jpg,jpeg,mp4,zip'],
        ]);

        $material = Material::create([
            'classroom_id' => $classroom->id,
            'created_by' => $user->id,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'content_type' => $validated['content_type'],
            'content_body' => $validated['content_body'] ?? null,
            'content_url' => $validated['content_url'] ?? null,
            'xp_reward' => $validated['xp_reward'] ?? 10,
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_published' => $validated['is_published'] ?? true,
        ]);

        if ($request->hasFile('files')) {
            foreach ($request->file('files') as $file) {
                $stored = $this->storage->store($file, "classrooms/{$classroom->id}/materials/{$material->id}");
                $material->attachments()->create($stored);
            }
        }

        AuditLogger::log($user, 'material.created', 'material', $material->id, [
            'classroom_id' => $classroom->id,
        ]);

        IndexMaterialForRagJob::dispatch($material->id);

        return response()->json([
            'message' => 'Materi berhasil dibuat.',
            'data' => $material->load('attachments', 'creator:id,name'),
        ], 201);
    }

    public function show(Request $request, Material $material): JsonResponse
    {
        $user = $request->user();
        $classroom = $material->classroom;
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke materi ini.');

        if (! $classroom->canManage($user) && ! $material->is_published) {
            abort(404, 'Materi belum dipublikasikan.');
        }

        $material->load(['attachments', 'creator:id,name', 'classroom:id,name']);

        if (! $classroom->canManage($user)) {
            $enrollment = ClassEnrollment::where('classroom_id', $classroom->id)
                ->where('student_id', $user->id)
                ->first();
            if ($enrollment) {
                $material->setAttribute(
                    'my_progress',
                    LearningProgress::where('enrollment_id', $enrollment->id)
                        ->where('material_id', $material->id)
                        ->first()
                );
            }
        }

        return response()->json([
            'message' => 'Detail materi berhasil diambil.',
            'data' => $material,
        ]);
    }

    public function update(Request $request, Material $material): JsonResponse
    {
        $user = $request->user();
        abort_unless($material->classroom->canManage($user), 403, 'Kamu tidak berhak mengubah materi ini.');

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'content_type' => ['sometimes', Rule::in(['document', 'video', 'link', 'text'])],
            'content_body' => ['nullable', 'string'],
            'content_url' => ['nullable', 'url', 'max:1000'],
            'xp_reward' => ['sometimes', 'integer', 'min:0', 'max:500'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_published' => ['sometimes', 'boolean'],
            'files' => ['sometimes', 'array', 'max:5'],
            'files.*' => ['file', 'max:20480', 'mimes:pdf,doc,docx,ppt,pptx,txt,md,png,jpg,jpeg,mp4,zip'],
        ]);

        $material->update(array_intersect_key($validated, array_flip([
            'title', 'description', 'content_type', 'content_body', 'content_url', 'xp_reward', 'sort_order', 'is_published',
        ])));

        if ($request->hasFile('files')) {
            foreach ($request->file('files') as $file) {
                $stored = $this->storage->store($file, "classrooms/{$material->classroom_id}/materials/{$material->id}");
                $material->attachments()->create($stored);
            }
        }

        AuditLogger::log($user, 'material.updated', 'material', $material->id);

        IndexMaterialForRagJob::dispatch($material->id);

        return response()->json([
            'message' => 'Materi berhasil diperbarui.',
            'data' => $material->fresh()->load('attachments', 'creator:id,name'),
        ]);
    }

    public function destroy(Request $request, Material $material): JsonResponse
    {
        $user = $request->user();
        abort_unless($material->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus materi ini.');

        foreach ($material->attachments as $attachment) {
            $this->storage->delete($attachment->storage_disk, $attachment->file_path);
        }

        $id = $material->id;
        $material->delete();

        AuditLogger::log($user, 'material.deleted', 'material', $id);

        return response()->json([
            'message' => 'Materi berhasil dihapus.',
        ]);
    }

    public function complete(Request $request, Material $material): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa'), 403, 'Hanya Siswa yang dapat menandai penyelesaian materi.');
        abort_unless($material->is_published, 404, 'Materi tidak ditemukan.');

        $enrollment = ClassEnrollment::where('classroom_id', $material->classroom_id)
            ->where('student_id', $user->id)
            ->whereIn('status', ['active', 'completed'])
            ->first();

        abort_unless($enrollment, 403, 'Kamu tidak terdaftar di kelas ini.');

        $progress = LearningProgress::updateOrCreate(
            ['enrollment_id' => $enrollment->id, 'material_id' => $material->id],
            [
                'status' => 'completed',
                'progress_percentage' => 100,
                'completed_at' => now(),
            ]
        );

        $xpStatus = null;
        if ($material->xp_reward > 0) {
            $xpStatus = $this->gamification->awardXp(
                $user,
                $material->xp_reward,
                'material_completed',
                $material->id,
                $material->classroom_id
            );
        }

        return response()->json([
            'message' => 'Materi berhasil ditandai selesai.',
            'data' => [
                'progress' => $progress,
                'user_level' => $xpStatus,
            ],
        ]);
    }

    public function downloadAttachment(Request $request, MaterialAttachment $attachment): StreamedResponse
    {
        $material = $attachment->material;
        $user = $request->user();
        $classroom = $material->classroom;

        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke file ini.');
        if (! $classroom->canManage($user) && ! $material->is_published) {
            abort(404, 'Materi belum dipublikasikan.');
        }

        return $this->storage->download($attachment->storage_disk, $attachment->file_path, $attachment->file_name);
    }
}
