<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Classroom extends Model
{
    protected $fillable = [
        'created_by',
        'name',
        'description',
        'class_code',
        'class_type',
        'status',
        'passing_score',
        'start_date',
        'end_date',
    ];

    protected function casts(): array
    {
        return [
            'passing_score' => 'integer',
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }

    public static function generateUniqueCode(): string
    {
        do {
            $code = strtoupper(Str::random(8));
        } while (self::where('class_code', $code)->exists());

        return $code;
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function teachers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'class_teachers', 'classroom_id', 'teacher_id')
            ->withPivot('assigned_at');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(ClassEnrollment::class);
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(Invitation::class);
    }

    public function materials(): HasMany
    {
        return $this->hasMany(Material::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    public function exams(): HasMany
    {
        return $this->hasMany(Exam::class);
    }

    public function discussions(): HasMany
    {
        return $this->hasMany(Discussion::class);
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(Schedule::class);
    }

    public function hasTeacher(User $user): bool
    {
        return $this->teachers()->where('users.id', $user->id)->exists();
    }

    public function hasActiveStudent(User $user): bool
    {
        return $this->enrollments()
            ->where('student_id', $user->id)
            ->whereIn('status', ['active', 'completed'])
            ->exists();
    }

    public function canManage(User $user): bool
    {
        return $user->hasRole('admin') || ($user->hasRole('guru') && $this->hasTeacher($user));
    }

    public function canAccess(User $user): bool
    {
        return $this->canManage($user) || $this->hasActiveStudent($user);
    }
}
