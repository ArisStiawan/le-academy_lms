<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\Comment;
use App\Models\Discussion;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DiscussionController extends Controller
{
    public function index(Request $request, Classroom $classroom): JsonResponse
    {
        abort_unless($classroom->canAccess($request->user()), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        $discussions = $classroom->discussions()
            ->with('user:id,name')
            ->withCount('comments')
            ->orderByDesc('is_pinned')
            ->latest('id')
            ->paginate(20);

        return response()->json([
            'message' => 'Daftar diskusi berhasil diambil.',
            'data' => $discussions,
        ]);
    }

    public function store(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke kelas ini.');

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'content' => ['required', 'string', 'max:10000'],
            'is_pinned' => ['sometimes', 'boolean'],
        ]);

        $isPinned = ! empty($validated['is_pinned']) && $classroom->canManage($user);

        $discussion = Discussion::create([
            'classroom_id' => $classroom->id,
            'user_id' => $user->id,
            'title' => $validated['title'],
            'content' => $validated['content'],
            'is_pinned' => $isPinned,
        ]);

        AuditLogger::log($user, 'discussion.created', 'discussion', $discussion->id);

        return response()->json([
            'message' => 'Topik diskusi berhasil dibuat.',
            'data' => $discussion->load('user:id,name'),
        ], 201);
    }

    public function show(Request $request, Discussion $discussion): JsonResponse
    {
        abort_unless($discussion->classroom->canAccess($request->user()), 403, 'Kamu tidak memiliki akses ke diskusi ini.');

        $discussion->load([
            'user:id,name',
            'rootComments.user:id,name',
            'rootComments.replies.user:id,name',
        ]);

        return response()->json([
            'message' => 'Detail diskusi berhasil diambil.',
            'data' => $discussion,
        ]);
    }

    public function storeComment(Request $request, Discussion $discussion): JsonResponse
    {
        $user = $request->user();
        abort_unless($discussion->classroom->canAccess($user), 403, 'Kamu tidak memiliki akses ke diskusi ini.');
        abort_unless(! $discussion->is_closed, 422, 'Diskusi sudah ditutup.');

        $validated = $request->validate([
            'content' => ['required', 'string', 'max:5000'],
            'parent_id' => ['nullable', 'integer', 'exists:comments,id'],
        ]);

        if (! empty($validated['parent_id'])) {
            $parent = Comment::findOrFail($validated['parent_id']);
            abort_unless((int) $parent->discussion_id === (int) $discussion->id, 422, 'Komentar induk tidak sesuai topik diskusi.');
        }

        $comment = Comment::create([
            'discussion_id' => $discussion->id,
            'user_id' => $user->id,
            'parent_id' => $validated['parent_id'] ?? null,
            'content' => $validated['content'],
        ]);

        return response()->json([
            'message' => 'Komentar berhasil ditambahkan.',
            'data' => $comment->load('user:id,name'),
        ], 201);
    }

    public function destroy(Request $request, Discussion $discussion): JsonResponse
    {
        $user = $request->user();
        $isOwner = (int) $discussion->user_id === (int) $user->id;
        abort_unless($isOwner || $discussion->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus diskusi ini.');

        $id = $discussion->id;
        $discussion->delete();
        AuditLogger::log($user, 'discussion.deleted', 'discussion', $id);

        return response()->json(['message' => 'Diskusi berhasil dihapus.']);
    }

    public function destroyComment(Request $request, Comment $comment): JsonResponse
    {
        $user = $request->user();
        $isOwner = (int) $comment->user_id === (int) $user->id;
        abort_unless($isOwner || $comment->discussion->classroom->canManage($user), 403, 'Kamu tidak berhak menghapus komentar ini.');

        $comment->delete();

        return response()->json(['message' => 'Komentar berhasil dihapus.']);
    }
}
