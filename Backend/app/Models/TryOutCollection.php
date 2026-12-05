<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TryOutCollection extends Model
{
    protected $fillable = ['year', 'sort_order'];

    protected $casts = ['year' => 'integer', 'sort_order' => 'integer'];

    public function tryOuts(): HasMany
    {
        return $this->hasMany(TryOut::class, 'collection_id');
    }
}
