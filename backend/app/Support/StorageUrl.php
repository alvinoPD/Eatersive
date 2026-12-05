<?php

namespace App\Support;

/**
 * Membangun URL publik untuk file di disk `public`.
 *
 * File disajikan lewat route API (/api/v1/files/...) sehingga gambar tetap
 * tampil meski symlink `public/storage` belum dibuat atau APP_URL di server
 * masih menunjuk ke localhost. Host URL mengikuti request yang sedang
 * berjalan, jadi otomatis benar di lokal maupun produksi.
 */
class StorageUrl
{
    /** Prefix route yang menyajikan file disk `public`. */
    public const ROUTE_PREFIX = '/api/v1/files';

    public static function for(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        // URL eksternal dan data URL dibiarkan apa adanya.
        if (str_starts_with($path, 'http') || str_starts_with($path, 'data:')) {
            return $path;
        }

        // Path absolut non-storage (aset frontend lama) juga dibiarkan.
        if (str_starts_with($path, '/') && ! str_starts_with($path, '/storage/')) {
            return $path;
        }

        $relative = ltrim($path, '/');

        if (str_starts_with($relative, 'storage/')) {
            $relative = substr($relative, strlen('storage/'));
        }

        return url(self::ROUTE_PREFIX.'/'.$relative);
    }
}
