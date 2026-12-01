<?php

namespace Tests\Feature\Api;

use App\Models\daftar_layanan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LayananTest extends TestCase
{
    use RefreshDatabase;

    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    private function image(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('cuci-sepatu.png', base64_decode(self::PNG));
    }

    public function test_index_returns_success_with_list(): void
    {
        daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        $response = $this->getJson('/api/v1/layanan');

        $response->assertOk();
        $response->assertJsonPath('success', true);
        $this->assertCount(1, $response->json('data'));
    }

    public function test_show_returns_layanan(): void
    {
        $layanan = daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        $response = $this->getJson("/api/v1/layanan/{$layanan->id}");

        $response->assertOk();
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.id', $layanan->id);
        $response->assertJsonPath('data.nama', 'Cuci Sepatu');
    }

    public function test_show_returns_404_when_layanan_not_found(): void
    {
        $response = $this->getJson('/api/v1/layanan/999');

        $response->assertStatus(404);
    }

    public function test_admin_can_create_layanan(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create([
            'email' => 'admin@example.com',
            'role' => 'admin',
        ]);

        $response = $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->post('/api/v1/layanan', [
                'nama' => 'Cuci Sepatu',
                'deskripsi' => 'Cuci sepatu kering',
                'harga' => 25000,
                'foto' => $this->image(),
            ], ['Accept' => 'application/json']);

        $response->assertCreated();
        $response->assertJsonPath('success', true);
        $this->assertNotEmpty($response->json('data.foto'));
        $this->assertDatabaseHas('daftar_layanans', [
            'nama' => 'Cuci Sepatu',
            'harga' => 25000,
        ]);
    }

    public function test_admin_must_upload_a_photo_when_creating_layanan(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/layanan', [
                'nama' => 'Cuci Sepatu',
                'deskripsi' => 'Cuci sepatu kering',
                'harga' => 25000,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('foto');
    }

    public function test_upload_photo_reports_server_upload_limit_clearly(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $layanan = daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        // Meniru file yang ditolak PHP (mis. melebihi upload_max_filesize).
        $file = new UploadedFile(__FILE__, 'foto.jpg', 'image/jpeg', UPLOAD_ERR_INI_SIZE, true);

        $response = $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->post("/api/v1/layanan/{$layanan->id}/foto", ['foto' => $file], ['Accept' => 'application/json']);

        $response->assertUnprocessable();
        $response->assertJsonValidationErrors('foto');
        $this->assertStringContainsString('melebihi batas server', $response->json('errors.foto.0'));
    }

    public function test_admin_can_update_layanan(): void
    {
        $admin = User::factory()->create([
            'email' => 'admin@example.com',
            'role' => 'admin',
        ]);

        $layanan = daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        $response = $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->putJson("/api/v1/layanan/{$layanan->id}", [
                'nama' => 'Cuci Sepatu Premium',
                'harga' => 35000,
            ]);

        $response->assertOk();
        $response->assertJsonPath('success', true);
        $this->assertDatabaseHas('daftar_layanans', [
            'id' => $layanan->id,
            'nama' => 'Cuci Sepatu Premium',
            'harga' => 35000,
        ]);
    }

    public function test_admin_can_delete_layanan(): void
    {
        $admin = User::factory()->create([
            'email' => 'admin@example.com',
            'role' => 'admin',
        ]);

        $layanan = daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        $response = $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->deleteJson("/api/v1/layanan/{$layanan->id}");

        $response->assertOk();
        $this->assertSoftDeleted('daftar_layanans', [
            'id' => $layanan->id,
        ]);
    }

    public function test_admin_can_restore_deleted_layanan(): void
    {
        $admin = User::factory()->create([
            'email' => 'admin@example.com',
            'role' => 'admin',
        ]);

        $layanan = daftar_layanan::create([
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);
        $layanan->delete();

        $token = $admin->createToken('auth_token')->plainTextToken;

        $this->withToken($token)
            ->postJson("/api/v1/layanan/{$layanan->id}/restore")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.nama', 'Cuci Sepatu');

        $this->assertNotSoftDeleted('daftar_layanans', [
            'id' => $layanan->id,
        ]);

        $this->getJson('/api/v1/layanan')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_guest_cannot_create_layanan(): void
    {
        $response = $this->postJson('/api/v1/layanan', [
            'nama' => 'Cuci Sepatu',
            'deskripsi' => 'Cuci sepatu kering',
            'harga' => 25000,
        ]);

        $response->assertStatus(401);
    }

    public function test_non_admin_cannot_create_layanan(): void
    {
        $customer = User::factory()->create([
            'email' => 'customer@example.com',
            'role' => 'user',
        ]);

        $response = $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/layanan', [
                'nama' => 'Cuci Sepatu',
                'deskripsi' => 'Cuci sepatu kering',
                'harga' => 25000,
            ]);

        $response->assertStatus(403);
    }
}
