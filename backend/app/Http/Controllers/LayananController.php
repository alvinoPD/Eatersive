<?php

namespace App\Http\Controllers;

use App\Models\daftar_layanan;
use App\Services\ImageStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LayananController extends Controller
{
    /** Batas ukuran foto layanan yang diinginkan aplikasi (KB). */
    private const FOTO_MAX_KB = 4096;

    /**
     * Display a listing of the resource (public).
     */
    public function index(Request $request): JsonResponse
    {
        $includeInactive = $request->boolean('include_inactive')
            && $request->user()?->role === 'admin';

        $layanan = daftar_layanan::query()
            ->when(! $includeInactive, fn ($query) => $query->where('aktif', true))
            ->orderBy('id')
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Daftar layanan berhasil diambil',
            'data' => $layanan,
        ]);
    }

    /**
     * Store a newly created resource in storage (admin).
     */
    public function store(Request $request, ImageStorageService $images): JsonResponse
    {
        $attributes = $request->validate([
            'foto' => ['required', ...$this->fotoRules()],
            'nama' => ['required', 'string', 'max:255'],
            'deskripsi' => ['nullable', 'string', 'max:65535'],
            'harga' => ['required', 'numeric', 'min:0'],
            'kategori' => ['nullable', 'string', 'max:32'],
            'estimasi' => ['nullable', 'string', 'max:64'],
            'aktif' => ['nullable', 'boolean'],
        ], $this->fotoMessages());

        $attributes['foto'] = $images->store($request->file('foto'), 'layanan-fotos');

        $layanan = daftar_layanan::create($attributes);

        return response()->json([
            'success' => true,
            'message' => 'Layanan berhasil ditambahkan',
            'data' => $layanan,
        ], 201);
    }

    /**
     * Display the specified resource (public).
     */
    public function show(Request $request, $id): JsonResponse
    {
        $layanan = daftar_layanan::find($id);

        if (! $layanan) {
            return response()->json([
                'success' => false,
                'message' => 'Layanan tidak ditemukan',
                'data' => null,
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => 'Layanan berhasil diambil',
            'data' => $layanan,
        ]);
    }

    /**
     * Update the specified resource in storage (admin).
     */
    public function update(Request $request, $id, ImageStorageService $images): JsonResponse
    {
        $layanan = daftar_layanan::find($id);

        if (! $layanan) {
            return $this->notFound();
        }

        $attributes = $request->validate([
            'foto' => ['sometimes', 'required', 'string', 'max:255'],
            'nama' => ['sometimes', 'required', 'string', 'max:255'],
            'deskripsi' => ['sometimes', 'nullable', 'string', 'max:65535'],
            'harga' => ['sometimes', 'required', 'numeric', 'min:0'],
            'kategori' => ['sometimes', 'nullable', 'string', 'max:32'],
            'estimasi' => ['sometimes', 'nullable', 'string', 'max:64'],
            'aktif' => ['sometimes', 'boolean'],
        ]);

        if ($request->hasFile('foto')) {
            $request->validate([
                'foto' => $this->fotoRules(),
            ], $this->fotoMessages());
            $images->delete($layanan->getRawOriginal('foto'));
            $attributes['foto'] = $images->store($request->file('foto'), 'layanan-fotos');
        }

        $layanan->update($attributes);

        return response()->json([
            'success' => true,
            'message' => 'Layanan berhasil diperbarui',
            'data' => $layanan->fresh(),
        ]);
    }

    /**
     * Upload/ganti foto layanan (admin).
     */
    public function uploadPhoto(Request $request, $id, ImageStorageService $images): JsonResponse
    {
        $layanan = daftar_layanan::find($id);

        if (! $layanan) {
            return $this->notFound();
        }

        $request->validate([
            'foto' => ['required', ...$this->fotoRules()],
        ], $this->fotoMessages());

        $images->delete($layanan->getRawOriginal('foto'));
        $layanan->update(['foto' => $images->store($request->file('foto'), 'layanan-fotos')]);

        return response()->json([
            'success' => true,
            'message' => 'Foto layanan berhasil diperbarui',
            'data' => $layanan->fresh(),
        ]);
    }

    /**
     * Remove the specified resource from storage (admin).
     */
    public function destroy($id): JsonResponse
    {
        $layanan = daftar_layanan::find($id);

        if (! $layanan) {
            return $this->notFound();
        }

        // Soft delete agar penghapusan bisa diurungkan; file foto tetap disimpan.
        $layanan->delete();

        return response()->json([
            'success' => true,
            'message' => 'Layanan berhasil dihapus',
            'data' => null,
        ]);
    }

    /**
     * Pulihkan layanan yang baru saja dihapus (admin).
     */
    public function restore($id): JsonResponse
    {
        $layanan = daftar_layanan::withTrashed()->find($id);

        if (! $layanan) {
            return $this->notFound();
        }

        $layanan->restore();

        return response()->json([
            'success' => true,
            'message' => 'Layanan berhasil dipulihkan',
            'data' => $layanan->fresh(),
        ]);
    }

    /**
     * Aturan validasi foto, dibatasi juga oleh konfigurasi upload PHP server
     * agar file yang pasti ditolak server tidak lolos ke tahap penyimpanan.
     */
    private function fotoRules(): array
    {
        return ['image', 'mimes:jpg,jpeg,png,webp', 'max:'.$this->fotoMaxKb()];
    }

    /**
     * Pesan validasi foto dalam bahasa Indonesia, termasuk pesan khusus saat
     * server menolak unggahan (UPLOAD_ERR_INI_SIZE dan sejenisnya).
     */
    private function fotoMessages(): array
    {
        $maxMb = round($this->fotoMaxKb() / 1024, 2);

        return [
            'foto.uploaded' => "Foto gagal diunggah. Ukuran foto melebihi batas server (maksimal {$maxMb} MB). Kecilkan foto lalu coba lagi.",
            'foto.max' => "Ukuran foto maksimal {$maxMb} MB.",
            'foto.image' => 'File foto harus berupa gambar.',
            'foto.mimes' => 'Format foto harus JPG, PNG, atau WebP.',
        ];
    }

    /**
     * Batas ukuran foto efektif (KB): nilai aplikasi, upload_max_filesize, dan
     * post_max_size (dikurangi ruang untuk field lain) diambil yang terkecil.
     */
    private function fotoMaxKb(): int
    {
        $limits = [self::FOTO_MAX_KB * 1024];

        $uploadMax = $this->iniBytes((string) ini_get('upload_max_filesize'));
        if ($uploadMax > 0) {
            $limits[] = $uploadMax;
        }

        $postMax = $this->iniBytes((string) ini_get('post_max_size'));
        if ($postMax > 0) {
            $limits[] = max(0, $postMax - (64 * 1024));
        }

        return max(1, intdiv(min($limits), 1024));
    }

    /** Mengubah nilai shorthand php.ini (mis. "8M") menjadi byte. */
    private function iniBytes(string $value): int
    {
        $value = trim($value);
        if ($value === '' || $value === '-1') {
            return 0;
        }

        $unit = strtolower(substr($value, -1));
        $number = (int) $value;

        return match ($unit) {
            'g' => $number * 1024 * 1024 * 1024,
            'm' => $number * 1024 * 1024,
            'k' => $number * 1024,
            default => $number,
        };
    }

    private function notFound(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Layanan tidak ditemukan',
            'data' => null,
        ], 404);
    }
}
