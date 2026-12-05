<?php

namespace App\Models;

use App\Support\StorageUrl;
use Illuminate\Database\Eloquent\Model;

class PesananFoto extends Model
{
    protected $fillable = ['kode_grup', 'path', 'sisi', 'urutan'];

    protected $appends = ['url'];

    /** URL publik untuk ditampilkan di frontend. */
    public function getUrlAttribute(): ?string
    {
        return StorageUrl::for($this->path);
    }
}
