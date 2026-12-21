<?php

namespace App\Policies;

use App\Models\Classroom;
use App\Models\User;

class ClassroomPolicy
{
    public function view(User $user, Classroom $classroom): bool
    {
        return $classroom->canAccess($user);
    }

    public function create(User $user): bool
    {
        return $user->hasAnyRole(['admin', 'guru']);
    }

    public function update(User $user, Classroom $classroom): bool
    {
        return $classroom->canManage($user);
    }

    public function delete(User $user, Classroom $classroom): bool
    {
        return $classroom->canManage($user);
    }

    public function manageTeachers(User $user, Classroom $classroom): bool
    {
        return $user->hasRole('admin') || ($user->hasRole('guru') && (int) $classroom->created_by === (int) $user->id);
    }

    public function manageContent(User $user, Classroom $classroom): bool
    {
        return $classroom->canManage($user);
    }
}
