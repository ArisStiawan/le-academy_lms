<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Models\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $notifications = Notification::where('user_id', $request->user()->id)
            ->latest('id')
            ->paginate(20);

        // Sisipkan status undangan terkini agar tombol Terima/Tolak akurat.
        $tokens = $notifications->getCollection()
            ->filter(fn (Notification $n) => $n->type === 'invitation' && ! empty($n->data['token']))
            ->pluck('data.token')
            ->all();

        $invitations = Invitation::with('classroom:id,name,class_code')
            ->whereIn('token', $tokens)
            ->get()
            ->keyBy('token');

        $notifications->getCollection()->each(function (Notification $n) use ($invitations) {
            $token = $n->data['token'] ?? null;
            $inv = $token ? $invitations->get($token) : null;

            $n->setAttribute('invitation', $inv ? [
                'id' => $inv->id,
                'token' => $inv->token,
                'status' => $inv->status,
                'expires_at' => $inv->expires_at?->toISOString(),
                'is_expired' => $inv->status === 'pending' && $inv->expires_at && $inv->expires_at->isPast(),
                'classroom' => $inv->classroom,
            ] : null);
        });

        $unreadCount = Notification::where('user_id', $request->user()->id)
            ->where('is_read', false)
            ->count();

        return response()->json([
            'message' => 'Daftar notifikasi berhasil diambil.',
            'data' => $notifications,
            'unread_count' => $unreadCount,
        ]);
    }

    public function markRead(Request $request, Notification $notification): JsonResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403, 'Notifikasi ini bukan milik Anda.');

        if (! $notification->is_read) {
            $notification->update(['is_read' => true]);
        }

        return response()->json([
            'message' => 'Notifikasi ditandai sudah dibaca.',
            'data' => $notification,
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        Notification::where('user_id', $request->user()->id)
            ->where('is_read', false)
            ->update(['is_read' => true]);

        return response()->json([
            'message' => 'Semua notifikasi ditandai sudah dibaca.',
        ]);
    }

    public function destroy(Request $request, Notification $notification): JsonResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403, 'Notifikasi ini bukan milik Anda.');

        $notification->delete();

        return response()->json(['message' => 'Notifikasi dihapus.']);
    }
}
