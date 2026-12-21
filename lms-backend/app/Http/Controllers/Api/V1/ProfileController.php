<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user()->load('profile');

        return response()->json([
            'message' => 'Profil berhasil diambil.',
            'data' => [
                'user' => $user,
                'roles' => $user->getRoleNames(),
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'photo_url' => ['nullable', 'url', 'max:500'],
            'bio' => ['nullable', 'string', 'max:2000'],
        ]);

        if (isset($validated['name'])) {
            $user->update(['name' => $validated['name']]);
        }

        $user->profile()->updateOrCreate(
            ['user_id' => $user->id],
            array_intersect_key($validated, array_flip(['phone', 'photo_url', 'bio']))
        );

        AuditLogger::log($user, 'profile.updated', 'user', $user->id);

        return response()->json([
            'message' => 'Profil berhasil diperbarui.',
            'data' => [
                'user' => $user->fresh()->load('profile'),
                'roles' => $user->getRoleNames(),
            ],
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        if (! Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Password saat ini tidak sesuai.'],
            ]);
        }

        $user->update(['password' => $validated['password']]);

        AuditLogger::log($user, 'profile.password_changed', 'user', $user->id);

        return response()->json([
            'message' => 'Password berhasil diperbarui.',
        ]);
    }
}
