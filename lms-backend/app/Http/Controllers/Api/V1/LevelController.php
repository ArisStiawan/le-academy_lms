<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Level;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LevelController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        abort_unless($request->user()->hasRole('admin'), 403, 'Hanya Admin yang berhak mengelola level gamifikasi.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        return response()->json([
            'message' => 'Daftar level berhasil diambil.',
            'data' => Level::orderBy('min_xp')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:levels,name'],
            'min_xp' => ['required', 'integer', 'min:0'],
        ]);

        $level = Level::create($validated);
        AuditLogger::log($request->user(), 'level.created', 'level', $level->id);

        return response()->json([
            'message' => 'Level berhasil dibuat.',
            'data' => $level,
        ], 201);
    }

    public function update(Request $request, Level $level): JsonResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100', Rule::unique('levels', 'name')->ignore($level->id)],
            'min_xp' => ['sometimes', 'required', 'integer', 'min:0'],
        ]);

        $level->update($validated);
        AuditLogger::log($request->user(), 'level.updated', 'level', $level->id);

        return response()->json([
            'message' => 'Level berhasil diperbarui.',
            'data' => $level->fresh(),
        ]);
    }

    public function destroy(Request $request, Level $level): JsonResponse
    {
        $this->ensureAdmin($request);

        if ($level->userLevels()->exists()) {
            return response()->json(['message' => 'Level sedang digunakan oleh pengguna dan tidak dapat dihapus.'], 422);
        }

        $id = $level->id;
        $level->delete();
        AuditLogger::log($request->user(), 'level.deleted', 'level', $id);

        return response()->json(['message' => 'Level berhasil dihapus.']);
    }
}
