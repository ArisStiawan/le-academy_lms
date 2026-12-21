<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Role;

class UserController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        abort_unless(
            $request->user()->hasRole('admin'),
            403,
            'Hanya Admin yang berhak mengelola pengguna.'
        );
    }

    public function index(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        $users = User::with('roles:id,name', 'profile')
            ->when(
                $request->role,
                fn ($q) => $q->whereHas('roles', fn ($r) => $r->where('name', $request->role))
            )
            ->when(
                $request->filled('is_active'),
                fn ($q) => $q->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN))
            )
            ->when(
                $request->search,
                fn ($q) => $q->where(function ($w) use ($request) {
                    $needle = '%'.mb_strtolower($request->search).'%';
                    $w->whereRaw('LOWER(name) LIKE ?', [$needle])
                        ->orWhereRaw('LOWER(email) LIKE ?', [$needle]);
                })
            )
            ->latest()
            ->paginate(20);

        return response()->json([
            'message' => 'Daftar pengguna berhasil diambil.',
            'data' => $users,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', Rule::in(['admin', 'guru', 'siswa'])],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        Role::firstOrCreate(['name' => $validated['role'], 'guard_name' => 'web']);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $user->syncRoles([$validated['role']]);
        $user->profile()->create([]);

        AuditLogger::log($request->user(), 'user.created', 'user', $user->id, [
            'role' => $validated['role'],
        ]);

        return response()->json([
            'message' => 'Pengguna berhasil dibuat.',
            'data' => $user->load('roles:id,name', 'profile'),
        ], 201);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->ensureAdmin($request);

        return response()->json([
            'message' => 'Detail pengguna berhasil diambil.',
            'data' => $user->load('roles:id,name', 'profile'),
        ]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['sometimes', 'nullable', 'string', 'min:8'],
            'role' => ['sometimes', Rule::in(['admin', 'guru', 'siswa'])],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if ($user->id === $request->user()->id) {
            if (array_key_exists('is_active', $validated) && ! $validated['is_active']) {
                return response()->json(['message' => 'Admin tidak dapat menonaktifkan akun sendiri.'], 422);
            }
            if (isset($validated['role']) && $validated['role'] !== 'admin') {
                return response()->json(['message' => 'Admin tidak dapat menurunkan role sendiri.'], 422);
            }
        }

        $updates = array_intersect_key($validated, array_flip(['name', 'email', 'is_active']));
        if (! empty($validated['password'])) {
            $updates['password'] = $validated['password'];
        }
        if ($updates) {
            $user->update($updates);
        }

        if (isset($validated['role'])) {
            Role::firstOrCreate(['name' => $validated['role'], 'guard_name' => 'web']);
            $user->syncRoles([$validated['role']]);
        }

        if (array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            $user->tokens()->delete();
        }

        AuditLogger::log($request->user(), 'user.updated', 'user', $user->id, [
            'role' => $validated['role'] ?? null,
            'is_active' => $validated['is_active'] ?? null,
        ]);

        return response()->json([
            'message' => 'Pengguna berhasil diperbarui.',
            'data' => $user->fresh()->load('roles:id,name', 'profile'),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->ensureAdmin($request);

        if ($user->id === $request->user()->id) {
            return response()->json(['message' => 'Admin tidak dapat menghapus akun sendiri.'], 422);
        }

        $targetId = $user->id;
        $user->tokens()->delete();
        $user->delete();

        AuditLogger::log($request->user(), 'user.deleted', 'user', $targetId);

        return response()->json([
            'message' => 'Pengguna berhasil dihapus.',
        ]);
    }
}
