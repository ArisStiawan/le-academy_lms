<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Level extends Model
{
    protected $fillable = ['name', 'min_xp'];

    protected function casts(): array
    {
        return [
            'min_xp' => 'integer',
        ];
    }

    public function userLevels(): HasMany
    {
        return $this->hasMany(UserLevel::class);
    }
}
