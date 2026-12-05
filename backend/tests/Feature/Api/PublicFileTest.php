<?php

namespace Tests\Feature\Api;

use App\Support\StorageUrl;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PublicFileTest extends TestCase
{
    /** PNG 1x1 piksel untuk menguji penyajian gambar. */
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

    public function test_stored_image_is_served_through_api_route(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('layanan-fotos/contoh.png', base64_decode(self::PNG));

        $response = $this->get('/api/v1/files/layanan-fotos/contoh.png');

        $response->assertOk();
        $response->assertHeader('content-type', 'image/png');
        $this->assertStringContainsString('max-age=604800', (string) $response->headers->get('cache-control'));
    }

    public function test_missing_file_returns_not_found(): void
    {
        Storage::fake('public');

        $this->get('/api/v1/files/layanan-fotos/tidak-ada.png')->assertNotFound();
    }

    public function test_non_image_file_is_rejected(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('layanan-fotos/rahasia.txt', 'isi');

        $this->get('/api/v1/files/layanan-fotos/rahasia.txt')->assertNotFound();
    }

    public function test_storage_url_points_to_api_file_route(): void
    {
        $this->assertSame(
            url('/api/v1/files/layanan-fotos/a.jpg'),
            StorageUrl::for('layanan-fotos/a.jpg'),
        );

        $this->assertSame(
            url('/api/v1/files/layanan-fotos/a.jpg'),
            StorageUrl::for('/storage/layanan-fotos/a.jpg'),
        );

        $this->assertSame('https://cdn.example.com/a.jpg', StorageUrl::for('https://cdn.example.com/a.jpg'));
        $this->assertSame('/img/logo.png', StorageUrl::for('/img/logo.png'));
        $this->assertNull(StorageUrl::for(null));
    }
}
