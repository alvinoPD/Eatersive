<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Support\StorageUrl;

class daftar_layanan extends Model
{
    use SoftDeletes;

    protected $table = 'daftar_layanans';

    protected $fillable = [
        'foto',
        'nama',
        'deskripsi',
        'harga',
        'kategori',
        'estimasi',
        'aktif',
    ];

    protected function casts(): array
    {
        return [
            'harga' => 'decimal:2',
            'aktif' => 'boolean',
        ];
    }

    /** Foto bisa berupa path storage, URL eksternal, atau data URL lama. */
    protected function foto(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value): ?string => StorageUrl::for($value),
        );
    }

    public function pesanan(): HasMany
    {
        return $this->hasMany(Pesanan::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Riview::class);
    }
}
