# Integrasi Pembayaran Midtrans (QRIS, E-Wallet, Virtual Account)

Dokumen ini menjelaskan **apa yang dibangun**, **cara kerjanya**, **langkah yang harus Anda lakukan**, dan **cara mengujinya**. Ditulis untuk dipahami tanpa harus membaca kode terlebih dahulu.

---

## 1. Ringkasan

Sebelumnya metode QRIS hanya dicatat sebagai teks di database:

- pelanggan memilih QRIS,
- pesanan dibuat dengan `status_pembayaran = pending`,
- tidak ada QR yang bisa discan dan tidak ada cara pembayaran selesai.

Setelah integrasi ini:

- pelanggan memilih QRIS / E-Wallet / Virtual Account,
- backend membuat transaksi ke **Midtrans Snap** dan mengembalikan token,
- frontend menampilkan **popup pembayaran Snap** berisi pilihan QRIS (GoPay, DANA, OVO, ShopeePay, LinkAja), e-wallet, dan transfer bank/VA,
- setelah pelanggan membayar, status pembayaran berubah menjadi **Lunas** secara otomatis lewat webhook (produksi) atau sinkronisasi status (lokal/sandbox),
- status tersebut terlihat di halaman konfirmasi, lacak pesanan, pesanan saya, dan dashboard owner.

Mode yang dipakai adalah **sandbox**: tidak ada uang sungguhan, aman untuk demo ke guru.

---

## 2. Keputusan desain

| Keputusan | Alasan |
|---|---|
| Memakai **Midtrans Snap** (popup), bukan Core API | Snap langsung menyediakan QRIS, e-wallet, dan VA dalam satu tampilan. Tidak perlu membuat gambar QR sendiri atau menangani callback per kanal. |
| Memakai **HTTP client Laravel**, bukan SDK `midtrans/midtrans-php` | Snap API hanya butuh HTTP + Basic Auth. Tanpa dependensi tambahan, lebih mudah diuji dengan `Http::fake()` dan tidak ada risiko versi paket. |
| Transaksi dibuat **per kode grup**, bukan per pesanan | Satu checkout bisa berisi beberapa layanan. Satu pembayaran harus melunasi seluruh grup, bukan satu baris pesanan saja. |
| Webhook + sync | Webhook adalah cara resmi di produksi. Sync dipakai saat demo lokal karena `localhost` tidak bisa menerima notifikasi Midtrans. |
| Status pembayaran hanya diubah **server** | Frontend tidak boleh bisa mengaku "sudah lunas". |
| Kunci disimpan di `backend/.env` | `.env` sudah di-ignore Git. Yang masuk repo hanya placeholder. |

---

## 3. Alur pembayaran

```
Pelanggan                    Frontend                      Backend                     Midtrans
   |                            |                             |                            |
   | pilih QRIS, klik Booking   |                             |                            |
   |--------------------------->| POST /orders (per layanan)  |                            |
   |                            |---------------------------->| simpan pesanan + pembayaran|
   |                            |<----------------------------| status: pending            |
   |                            |                             |                            |
   |                            | POST /orders/payment/charge |                            |
   |                            |---------------------------->| buat transaksi Snap        |
   |                            |                             |--------------------------->|
   |                            |<----------------------------|<---------------------------|
   |                            |        snap_token           | simpan token + order_id    |
   |                            |                             |                            |
   |<--- popup Snap (QRIS/e-wallet/VA) ---------------------|                            |
   | scan QR / pilih e-wallet / VA ------------------------------------------------------>|
   |                            |                             |<--- webhook (produksi) ----|
   |                            | POST /orders/payment/sync   |                            |
   |                            |---------------------------->| cek status ke Midtrans     |
   |                            |                             |--------------------------->|
   |                            |<----------------------------| pembayaran: paid           |
   |<--- halaman konfirmasi (Lunas) -------------------------|                            |
```

---

## 4. Yang harus Anda lakukan (langkah manual)

### Langkah 1 — Daftar akun sandbox Midtrans (±5–10 menit)

1. Buka <https://dashboard.sandbox.midtrans.com/register>.
2. Isi email aktif, password, dan nama bisnis (boleh `EaterSive`).
3. Verifikasi email, lalu login.
4. Tidak perlu KTP, NIB, NPWP, atau rekening bank — itu hanya untuk production.

### Langkah 2 — Ambil dua kunci

1. Di dashboard sandbox, buka **Settings → Access Keys**.
2. Salin:
   - **Server Key** — diawali `SB-Mid-server-...` (rahasia, hanya untuk backend).
   - **Client Key** — diawali `SB-Mid-client-...` (dipakai popup di browser).
3. Jangan pernah memakai **Production** key (`Mid-server-...`) untuk tugas ini.

### Langkah 3 — Isi `backend/.env`

Tambahkan di bagian bawah file:

```dotenv
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxxxxxx
MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxxxxxx
MIDTRANS_IS_PRODUCTION=false
```

Lalu bersihkan cache config:

```bash
cd backend
php artisan config:clear
```

### Langkah 4 — Jalankan migrasi

```bash
cd backend
php artisan migrate
```

Perintah ini menambah kolom Midtrans pada tabel `pembayarans`.

### Langkah 5 — Jalankan aplikasi

```bash
# terminal 1
cd backend
php artisan serve

# terminal 2
cd frontend
npm run dev
```

### Langkah 6 — Uji pembayaran

1. Login sebagai pelanggan, pilih layanan, lanjut ke halaman pembayaran.
2. Pilih **QRIS (Pembayaran Instan)**, isi alamat, klik **Booking Sekarang**.
3. Popup Midtrans muncul. Pilih **QRIS**, lalu gunakan tombol **simulasi pembayaran** yang disediakan halaman sandbox untuk menandai transaksi berhasil.
4. Halaman konfirmasi harus menampilkan **Status Pembayaran: Lunas**.
5. Cek juga di dashboard owner — status pembayaran ikut menjadi Lunas.

> **Penting:** QRIS sandbox **tidak bisa discan** dengan aplikasi GoPay/DANA asli untuk membayar sungguhan. Pembayaran disimulasikan lewat halaman/simulator sandbox. Ini normal dan justru membuktikan tidak ada uang nyata yang terpakai.

### Langkah 7 — (Opsional) Webhook untuk demo online

Webhook hanya diperlukan bila backend bisa diakses publik (misalnya lewat ngrok atau hosting). Untuk `localhost`, langkah ini boleh dilewati karena frontend memakai sinkronisasi status.

1. Jalankan tunnel, misalnya `ngrok http 8000`.
2. Di dashboard Midtrans: **Settings → Configuration → Notification URL**.
3. Isi: `https://<domain-ngrok>/api/v1/payments/midtrans/webhook`.

---

## 5. Detail teknis

### 5.1 Konfigurasi

`backend/config/midtrans.php`

| Env | Arti |
|---|---|
| `MIDTRANS_SERVER_KEY` | Kunci backend untuk membuat transaksi dan memverifikasi webhook. |
| `MIDTRANS_CLIENT_KEY` | Dikirim ke frontend untuk membuka popup Snap. |
| `MIDTRANS_IS_PRODUCTION` | `false` = sandbox, `true` = production. Default `false`. |

Endpoint yang dipakai otomatis mengikuti nilai `IS_PRODUCTION`:

- Snap sandbox: `https://app.sandbox.midtrans.com/snap/v1/transactions`
- Status sandbox: `https://api.sandbox.midtrans.com/v2/{order_id}/status`

### 5.2 Kolom baru pada `pembayarans`

| Kolom | Isi |
|---|---|
| `midtrans_order_id` | ID transaksi yang dikirim ke Midtrans (diindeks, dipakai webhook untuk mencocokkan). Satu grup bisa terdiri dari beberapa baris pembayaran, jadi nilainya boleh sama dalam satu grup. |
| `snap_token` | Token popup Snap. |
| `snap_url` | URL halaman pembayaran Snap (cadangan bila popup gagal dimuat). |
| `payment_type` | Kanal yang dipilih pelanggan, mis. `qris`, `gopay`, `bank_transfer`. |

### 5.3 Endpoint baru

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| `POST` | `/api/v1/orders/payment/charge` | Pelanggan login | Membuat transaksi Snap untuk satu `kode_grup`. Body: `{ "kode_grup": "..." }`. |
| `POST` | `/api/v1/orders/payment/sync` | Pelanggan login | Menanyakan status terbaru ke Midtrans lalu memperbarui database. |
| `POST` | `/api/v1/payments/midtrans/webhook` | Publik (diverifikasi signature) | Menerima notifikasi pembayaran dari Midtrans. |

Contoh respons `charge`:

```json
{
  "success": true,
  "message": "Transaksi pembayaran berhasil dibuat",
  "data": {
    "token": "66e4fa55-...",
    "redirect_url": "https://app.sandbox.midtrans.com/snap/v4/redirection/...",
    "client_key": "SB-Mid-client-...",
    "snap_js_url": "https://app.sandbox.midtrans.com/snap/snap.js",
    "gross_amount": 75000
  }
}
```

### 5.4 Pemetaan status Midtrans

| `transaction_status` | `fraud_status` | Status kita |
|---|---|---|
| `settlement` | — | `paid` |
| `capture` | `accept` | `paid` |
| `capture` | `challenge` | `pending` |
| `pending` | — | `pending` |
| `deny` | — | `failed` |
| `cancel` | — | `failed` |
| `expire` | — | `expired` |
| `refund` / `partial_refund` | — | `failed` (dana dikembalikan) |

Saat status berubah, `tanggal_bayar`, `transaction_id`, dan `payment_type` ikut diperbarui, dan satu catatan ditambahkan ke riwayat pesanan. Webhook bersifat **idempotent**: notifikasi berulang tidak menggandakan catatan.

### 5.5 Keamanan

- **Server Key tidak pernah dikirim ke frontend** dan tidak ditulis ke log.
- Webhook memverifikasi `signature_key` = `SHA512(order_id + status_code + gross_amount + server_key)`. Signature salah → `403`, status tidak berubah.
- Endpoint `charge` hanya bisa dipakai pemilik pesanan, hanya untuk grup yang belum lunas, dan menolak metode `cash`.
- Nominal selalu dihitung ulang dari database, bukan dari frontend.
- `MIDTRANS_IS_PRODUCTION` default `false`, sehingga tidak mungkin tanpa sengaja menembak production.
- Bila kunci belum diisi, endpoint mengembalikan pesan jelas, bukan error acak.

---

## 6. Checklist pengujian

- [ ] `php artisan migrate` sukses.
- [ ] `POST /orders/payment/charge` mengembalikan `token` (bukan `401`).
- [ ] Popup Snap muncul saat memilih QRIS dan klik Booking.
- [ ] Simulasi pembayaran sandbox mengubah status menjadi `Lunas`.
- [ ] Status yang sama terlihat di halaman konfirmasi, pesanan saya, dan dashboard owner.
- [ ] Pesanan cash **tidak** memunculkan popup dan tetap dicatat manual oleh owner.
- [ ] Menutup popup tanpa membayar tidak membuat pesanan ganda; tombol "Bayar Sekarang" tersedia di halaman konfirmasi.
- [ ] Webhook dengan signature salah ditolak `403`.
- [ ] Webhook yang dikirim dua kali tidak menggandakan riwayat.

---

## 7. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `Midtrans belum dikonfigurasi` | `MIDTRANS_SERVER_KEY` kosong | Isi `backend/.env`, lalu `php artisan config:clear`. |
| `401 Unauthorized` dari Midtrans | Kunci salah, atau memakai production key di mode sandbox | Pastikan key berawalan `SB-Mid-` dan `MIDTRANS_IS_PRODUCTION=false`. |
| Popup tidak muncul | `snap.js` diblokir jaringan/ekstensi | Kode otomatis membuka `redirect_url` sebagai cadangan. |
| QR tidak bisa discan aplikasi asli | Memang perilaku sandbox | Gunakan simulator pembayaran sandbox. |
| Status tetap "Belum dibayar" setelah simulasi | Sync gagal atau webhook belum diatur | Cek tab Network pada `payment/sync`, pastikan backend bisa menghubungi `api.sandbox.midtrans.com`. |
| `order_id has been taken` | Transaksi dengan ID sama dibuat ulang | Tidak terjadi karena setiap charge memakai ID unik; jika muncul, buat charge baru dari halaman konfirmasi. |

---

## 8. Batasan yang perlu disebut saat presentasi

- Ini **sandbox**, bukan pembayaran uang nyata. Untuk production perlu akun terverifikasi, rekening bisnis, dan Notification URL publik.
- QRIS/e-wallet/VA diproses oleh Midtrans; aplikasi kita tidak menyimpan data kartu atau kredensial pembayaran.
- Metode **cash** tetap ditandai manual oleh owner dan tidak melewati Midtrans.
- Refund otomatis belum ditangani; refund masih manual di dashboard Midtrans.

---

## 9. Kode lengkap per file

Bagian ini berisi **seluruh kode** yang perlu ada. Setiap file diberi label:

- **BUAT BARU** → file belum ada, buat di jalur yang tertera.
- **EDIT** → file sudah ada, ubah bagian yang ditunjukkan (jangan ganti seluruh isi kecuali diminta).

> Catatan status: pada sesi ini saya sudah membuat `config/midtrans.php`, migrasi, `MidtransException`, `MidtransService`, dan mengedit `Pembayaran.php`. File lain di bawah **belum** dibuat, jadi Anda bisa mengerjakannya sendiri mengikuti dokumen ini.

---

### 9.1 `backend/config/midtrans.php` — BUAT BARU

```php
<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Kunci Midtrans
    |--------------------------------------------------------------------------
    |
    | Server Key hanya dipakai backend (membuat transaksi & verifikasi webhook).
    | Client Key dikirim ke frontend untuk membuka popup Snap.
    | Kunci sandbox diawali "SB-Mid-", kunci production tidak.
    |
    */

    'server_key' => env('MIDTRANS_SERVER_KEY'),

    'client_key' => env('MIDTRANS_CLIENT_KEY'),

    /*
    |--------------------------------------------------------------------------
    | Mode
    |--------------------------------------------------------------------------
    |
    | false = sandbox (tidak ada uang sungguhan), true = production.
    | Sengaja default false agar tidak mungkin tanpa sengaja menembak production.
    |
    */

    'is_production' => (bool) env('MIDTRANS_IS_PRODUCTION', false),

    'timeout' => (int) env('MIDTRANS_TIMEOUT', 15),
];
```

---

### 9.2 `backend/database/migrations/2026_11_30_000001_add_midtrans_fields_to_pembayarans_table.php` — BUAT BARU

Nama file harus berakhiran `.php` dan tanggalnya setelah migrasi `create_pembayarans_table`. Setelah dibuat, jalankan `php artisan migrate`.

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('pembayarans', function (Blueprint $table) {
            // Satu transaksi Midtrans melunasi satu kode grup, sehingga beberapa
            // baris pembayaran boleh memakai midtrans_order_id yang sama.
            $table->string('midtrans_order_id')->nullable()->index()->after('transaction_id');
            $table->string('snap_token')->nullable()->after('midtrans_order_id');
            $table->text('snap_url')->nullable()->after('snap_token');
            $table->string('payment_type')->nullable()->after('snap_url');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pembayarans', function (Blueprint $table) {
            $table->dropColumn(['midtrans_order_id', 'snap_token', 'snap_url', 'payment_type']);
        });
    }
};
```

---

### 9.3 `backend/app/Exceptions/MidtransException.php` — BUAT BARU

Folder `app/Exceptions` mungkin belum ada; buat foldernya sekalian.

```php
<?php

namespace App\Exceptions;

use RuntimeException;

class MidtransException extends RuntimeException
{
    public function __construct(string $message, public readonly int $statusCode = 502)
    {
        parent::__construct($message);
    }
}
```

---

### 9.4 `backend/app/Services/MidtransService.php` — BUAT BARU

Folder `app/Services` mungkin belum ada; buat foldernya sekalian.

```php
<?php

namespace App\Services;

use App\Exceptions\MidtransException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class MidtransService
{
    public function isConfigured(): bool
    {
        return filled($this->serverKey());
    }

    public function serverKey(): ?string
    {
        $key = config('midtrans.server_key');

        return filled($key) ? (string) $key : null;
    }

    public function clientKey(): ?string
    {
        $key = config('midtrans.client_key');

        return filled($key) ? (string) $key : null;
    }

    public function isProduction(): bool
    {
        return (bool) config('midtrans.is_production', false);
    }

    public function snapJsUrl(): string
    {
        return $this->isProduction()
            ? 'https://app.midtrans.com/snap/snap.js'
            : 'https://app.sandbox.midtrans.com/snap/snap.js';
    }

    /**
     * Membuat transaksi Snap dan mengembalikan token popup pembayaran.
     *
     * @return array{token: string, redirect_url: string}
     */
    public function createTransaction(string $orderId, int $grossAmount, array $customer = []): array
    {
        $payload = [
            'transaction_details' => [
                'order_id' => $orderId,
                'gross_amount' => $grossAmount,
            ],
        ];

        if ($customer !== []) {
            $payload['customer_details'] = $customer;
        }

        $response = $this->request()
            ->post($this->snapBaseUrl().'/snap/v1/transactions', $payload);

        if ($response->failed()) {
            throw new MidtransException($this->errorMessage($response), $response->status());
        }

        $data = $response->json();
        $token = is_array($data) ? ($data['token'] ?? null) : null;

        if (! is_string($token) || $token === '') {
            throw new MidtransException('Respons Midtrans tidak berisi token pembayaran.');
        }

        return [
            'token' => $token,
            'redirect_url' => is_string($data['redirect_url'] ?? null) ? $data['redirect_url'] : '',
        ];
    }

    /**
     * Mengecek status transaksi langsung ke Midtrans.
     *
     * @return array<string, mixed>
     */
    public function transactionStatus(string $orderId): array
    {
        $response = $this->request()
            ->get($this->apiBaseUrl().'/v2/'.rawurlencode($orderId).'/status');

        if ($response->failed()) {
            throw new MidtransException($this->errorMessage($response), $response->status());
        }

        $data = $response->json();

        return is_array($data) ? $data : [];
    }

    /**
     * Memverifikasi signature notifikasi Midtrans:
     * SHA512(order_id + status_code + gross_amount + server_key).
     */
    public function hasValidSignature(array $payload): bool
    {
        $serverKey = $this->serverKey();
        $orderId = $payload['order_id'] ?? null;
        $statusCode = $payload['status_code'] ?? null;
        $grossAmount = $payload['gross_amount'] ?? null;
        $signature = $payload['signature_key'] ?? null;

        if (! $serverKey || ! is_string($orderId) || ! is_string($statusCode)
            || ! is_string($grossAmount) || ! is_string($signature)) {
            return false;
        }

        if ($orderId === '' || $statusCode === '' || $grossAmount === '' || $signature === '') {
            return false;
        }

        $expected = hash('sha512', $orderId.$statusCode.$grossAmount.$serverKey);

        return hash_equals($expected, $signature);
    }

    private function request(): PendingRequest
    {
        return Http::withBasicAuth((string) $this->serverKey(), '')
            ->acceptJson()
            ->asJson()
            ->timeout((int) config('midtrans.timeout', 15));
    }

    private function snapBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://app.midtrans.com'
            : 'https://app.sandbox.midtrans.com';
    }

    private function apiBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://api.midtrans.com'
            : 'https://api.sandbox.midtrans.com';
    }

    private function errorMessage(Response $response): string
    {
        $body = $response->json();
        $messages = is_array($body) ? ($body['error_messages'] ?? null) : null;

        if (is_array($messages) && $messages !== []) {
            return 'Midtrans menolak permintaan: '.implode(' ', array_map('strval', $messages));
        }

        if (is_array($body) && is_string($body['status_message'] ?? null)) {
            return 'Midtrans menolak permintaan: '.$body['status_message'];
        }

        return "Midtrans merespons dengan status HTTP {$response->status()}.";
    }
}
```

---

### 9.5 `backend/app/Models/Pembayaran.php` — EDIT

Tambahkan empat kolom baru ke dalam array `$fillable`. Hasil akhirnya:

```php
    protected $fillable = [
        'pesanan_id',
        'metode_pembayaran',
        'status_pembayaran',
        'jumlah',
        'transaction_id',
        'midtrans_order_id',
        'snap_token',
        'snap_url',
        'payment_type',
        'tanggal_bayar',
    ];
```

---

### 9.6 `backend/app/Http/Controllers/MidtransController.php` — BUAT BARU

Ini inti integrasinya: membuat transaksi, sinkronisasi status, dan menerima webhook.

```php
<?php

namespace App\Http\Controllers;

use App\Exceptions\MidtransException;
use App\Models\Pembayaran;
use App\Models\Pesanan;
use App\Models\PesananStatusHistory;
use App\Services\MidtransService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MidtransController extends Controller
{
    public function __construct(private readonly MidtransService $midtrans)
    {
    }

    /**
     * Membuat transaksi Snap untuk seluruh pesanan dalam satu kode grup.
     */
    public function charge(Request $request): JsonResponse
    {
        $attributes = $request->validate([
            'kode_grup' => ['required', 'string', 'max:24'],
        ]);

        $orders = $this->ordersForUser($request, $attributes['kode_grup']);

        if ($orders->isEmpty()) {
            return $this->error('Kelompok pesanan tidak ditemukan', 404);
        }

        if (! $this->midtrans->isConfigured() || ! $this->midtrans->clientKey()) {
            return $this->error(
                'Midtrans belum dikonfigurasi. Isi MIDTRANS_SERVER_KEY dan MIDTRANS_CLIENT_KEY di backend/.env.',
                503,
            );
        }

        $payments = $orders->pluck('pembayaran')->filter();

        if ($payments->isEmpty()) {
            return $this->error('Data pembayaran pesanan tidak ditemukan.', 422);
        }

        if ($payments->contains(fn (Pembayaran $payment) => $payment->status_pembayaran === 'paid')) {
            return $this->error('Pesanan ini sudah lunas.', 422);
        }

        $methods = $payments->pluck('metode_pembayaran')->unique()->values();

        if ($methods->contains('cash') || $methods->contains(null)) {
            return $this->error('Metode pembayaran cash tidak diproses lewat Midtrans.', 422);
        }

        $grossAmount = (int) round((float) $orders->sum('total_harga'));

        if ($grossAmount <= 0) {
            return $this->error('Total pembayaran tidak valid.', 422);
        }

        $first = $orders->first();
        $orderId = $this->midtransOrderId($attributes['kode_grup']);

        try {
            $transaction = $this->midtrans->createTransaction($orderId, $grossAmount, [
                'first_name' => $first->nama,
                'phone' => $first->nomor_telp,
            ]);
        } catch (MidtransException $exception) {
            return $this->error($exception->getMessage(), 502);
        }

        DB::transaction(function () use ($payments, $orderId, $transaction): void {
            foreach ($payments as $payment) {
                $payment->update([
                    'midtrans_order_id' => $orderId,
                    'snap_token' => $transaction['token'],
                    'snap_url' => $transaction['redirect_url'],
                ]);
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Transaksi pembayaran berhasil dibuat',
            'data' => [
                'token' => $transaction['token'],
                'redirect_url' => $transaction['redirect_url'],
                'client_key' => $this->midtrans->clientKey(),
                'snap_js_url' => $this->midtrans->snapJsUrl(),
                'gross_amount' => $grossAmount,
            ],
        ]);
    }

    /**
     * Menanyakan status terbaru ke Midtrans (pengganti webhook saat demo lokal).
     */
    public function sync(Request $request): JsonResponse
    {
        $attributes = $request->validate([
            'kode_grup' => ['required', 'string', 'max:24'],
        ]);

        $orders = $this->ordersForUser($request, $attributes['kode_grup']);

        if ($orders->isEmpty()) {
            return $this->error('Kelompok pesanan tidak ditemukan', 404);
        }

        if (! $this->midtrans->isConfigured()) {
            return $this->error('Midtrans belum dikonfigurasi.', 503);
        }

        $payment = $orders->pluck('pembayaran')
            ->filter()
            ->first(fn (Pembayaran $item) => filled($item->midtrans_order_id));

        if (! $payment) {
            return $this->error('Transaksi pembayaran belum dibuat untuk pesanan ini.', 422);
        }

        try {
            $payload = $this->midtrans->transactionStatus($payment->midtrans_order_id);
        } catch (MidtransException $exception) {
            return $this->error($exception->getMessage(), 502);
        }

        $this->applyStatus($orders->pluck('pembayaran')->filter(), $payload);

        $latest = Pembayaran::where('midtrans_order_id', $payment->midtrans_order_id)->get();

        return response()->json([
            'success' => true,
            'message' => 'Status pembayaran diperbarui',
            'data' => [
                'status_pembayaran' => $latest->first()?->status_pembayaran ?? 'pending',
                'payment_type' => $latest->first()?->payment_type,
                'paid' => $latest->contains(fn (Pembayaran $item) => $item->status_pembayaran === 'paid'),
            ],
        ]);
    }

    /**
     * Menerima notifikasi pembayaran dari Midtrans (tanpa login, diverifikasi signature).
     */
    public function webhook(Request $request): JsonResponse
    {
        $payload = $request->all();

        if (! $this->midtrans->isConfigured()) {
            return $this->error('Midtrans belum dikonfigurasi.', 503);
        }

        if (! $this->midtrans->hasValidSignature($payload)) {
            return $this->error('Signature notifikasi tidak valid.', 403);
        }

        $orderId = is_string($payload['order_id'] ?? null) ? $payload['order_id'] : '';

        $payments = Pembayaran::where('midtrans_order_id', $orderId)->get();

        if ($payments->isEmpty()) {
            // Balas 200 agar Midtrans tidak terus mengulang notifikasi yang tidak kita kenal.
            return response()->json([
                'success' => true,
                'message' => 'Notifikasi diabaikan: transaksi tidak ditemukan.',
                'data' => null,
            ]);
        }

        $this->applyStatus($payments, $payload);

        return response()->json([
            'success' => true,
            'message' => 'Status pembayaran berhasil diperbarui',
            'data' => null,
        ]);
    }

    /**
     * @param  Collection<int, Pembayaran>  $payments
     * @param  array<string, mixed>  $payload
     */
    private function applyStatus(Collection $payments, array $payload): void
    {
        $status = $this->mapStatus($payload);
        $transactionId = is_string($payload['transaction_id'] ?? null) ? $payload['transaction_id'] : null;
        $paymentType = is_string($payload['payment_type'] ?? null) ? $payload['payment_type'] : null;

        $orderStatuses = Pesanan::whereIn('id', $payments->pluck('pesanan_id'))
            ->pluck('status', 'id');

        DB::transaction(function () use ($payments, $status, $transactionId, $paymentType, $orderStatuses): void {
            foreach ($payments as $payment) {
                $previous = $payment->status_pembayaran;

                $payment->status_pembayaran = $status;

                if ($transactionId) {
                    $payment->transaction_id = $transactionId;
                }

                if ($paymentType) {
                    $payment->payment_type = $paymentType;
                }

                $payment->tanggal_bayar = $status === 'paid'
                    ? ($payment->tanggal_bayar ?? now())
                    : null;

                $payment->save();

                if ($previous === $status || ! in_array($status, ['paid', 'failed', 'expired'], true)) {
                    continue;
                }

                PesananStatusHistory::create([
                    'pesanan_id' => $payment->pesanan_id,
                    'status' => $orderStatuses[$payment->pesanan_id] ?? 'pending',
                    'catatan' => $this->historyNote($status, $paymentType),
                    'changed_by' => null,
                ]);
            }
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function mapStatus(array $payload): string
    {
        $transaction = $payload['transaction_status'] ?? 'pending';
        $fraud = $payload['fraud_status'] ?? null;

        return match ($transaction) {
            'settlement' => 'paid',
            'capture' => $fraud === 'challenge' ? 'pending' : 'paid',
            'deny', 'cancel', 'failure', 'refund', 'partial_refund' => 'failed',
            'expire' => 'expired',
            default => 'pending',
        };
    }

    private function historyNote(string $status, ?string $paymentType): string
    {
        return match ($status) {
            'paid' => 'Pembayaran '.($paymentType ? strtoupper($paymentType) : 'online').' diterima melalui Midtrans.',
            'expired' => 'Pembayaran kedaluwarsa.',
            default => 'Pembayaran gagal.',
        };
    }

    /**
     * @return Collection<int, Pesanan>
     */
    private function ordersForUser(Request $request, string $kodeGrup): Collection
    {
        return Pesanan::with('pembayaran')
            ->where('kode_grup', $kodeGrup)
            ->where('user_id', $request->user()->id)
            ->get();
    }

    private function midtransOrderId(string $kodeGrup): string
    {
        return $kodeGrup.'-'.now()->format('ymdHis').'-'.Str::upper(Str::random(3));
    }

    private function error(string $message, int $status): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'data' => null,
        ], $status);
    }
}
```

---

### 9.7 `backend/routes/api.php` — EDIT

**a. Tambahkan import** di bagian atas, setelah import controller lain:

```php
use App\Http\Controllers\MidtransController;
```

**b. Tambahkan dua route di dalam grup `Route::prefix('orders')->middleware('auth:sanctum')`**, tepat setelah `Route::post('/', ...)`:

```php
        Route::post('/payment/charge', [MidtransController::class, 'charge'])->name('api.v1.orders.payment.charge');
        Route::post('/payment/sync', [MidtransController::class, 'sync'])->name('api.v1.orders.payment.sync');
```

**c. Tambahkan route webhook di luar grup `orders`**, setelah grup tersebut ditutup, masih di dalam `Route::prefix('v1')`:

```php
    // Tanpa auth: dipanggil Midtrans, keamanannya lewat signature_key.
    Route::post('/payments/midtrans/webhook', [MidtransController::class, 'webhook'])
        ->name('api.v1.payments.midtrans.webhook');
```

---

### 9.8 `backend/.env.example` — EDIT

Tambahkan di bagian paling bawah:

```dotenv
# Midtrans. Gunakan kunci sandbox (SB-Mid-...) selama pengembangan.
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false
```

Lalu isi nilai sebenarnya di `backend/.env` (bukan di `.env.example`).

---

### 9.9 `backend/tests/Feature/Api/MidtransPaymentTest.php` — BUAT BARU

Tes ini memakai `Http::fake()`, jadi **tidak butuh kunci sandbox asli** dan tidak mengirim uang/permintaan ke Midtrans.

```php
<?php

namespace Tests\Feature\Api;

use App\Models\daftar_layanan;
use App\Models\Pembayaran;
use App\Models\Pesanan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class MidtransPaymentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'midtrans.server_key' => 'SB-Mid-server-test',
            'midtrans.client_key' => 'SB-Mid-client-test',
            'midtrans.is_production' => false,
        ]);
    }

    private function pesanan(User $user, string $metode = 'qris', array $attributes = []): Pesanan
    {
        $layanan = daftar_layanan::create([
            'nama' => 'Deep Cleaning',
            'deskripsi' => 'Cuci menyeluruh',
            'harga' => 50000,
            'kategori' => 'Cleaning',
            'estimasi' => '2–3 Hari',
            'aktif' => true,
        ]);

        $pesanan = Pesanan::create(array_merge([
            'kode_pesanan' => 'ETS-'.Str::upper(Str::random(8)),
            'kode_grup' => 'GRP-'.Str::upper(Str::random(8)),
            'nama' => $user->name,
            'nomor_telp' => '081234567890',
            'alamat' => 'Jl. Melati No. 5',
            'status' => 'pending',
            'jumlah' => 1,
            'subtotal' => 50000,
            'total_harga' => 50000,
            'user_id' => $user->id,
            'layanan_id' => $layanan->id,
        ], $attributes));

        Pembayaran::create([
            'pesanan_id' => $pesanan->id,
            'metode_pembayaran' => $metode,
            'status_pembayaran' => 'pending',
            'jumlah' => $pesanan->total_harga,
        ]);

        return $pesanan->load('pembayaran');
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, string>
     */
    private function webhookPayload(Pembayaran $payment, array $overrides = []): array
    {
        $payload = array_merge([
            'order_id' => (string) $payment->midtrans_order_id,
            'status_code' => '200',
            'gross_amount' => '50000.00',
            'transaction_status' => 'settlement',
            'fraud_status' => 'accept',
            'transaction_id' => 'trx-test-1',
            'payment_type' => 'qris',
        ], $overrides);

        $payload['signature_key'] = hash(
            'sha512',
            $payload['order_id'].$payload['status_code'].$payload['gross_amount'].config('midtrans.server_key'),
        );

        return $payload;
    }

    public function test_customer_can_create_snap_transaction_for_their_group(): void
    {
        Http::fake([
            'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
                'token' => 'snap-token-123',
                'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/abc',
            ], 201),
        ]);

        $user = User::factory()->create();
        $pesanan = $this->pesanan($user);

        $response = $this->withToken($user->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => $pesanan->kode_grup]);

        $response->assertOk()
            ->assertJsonPath('data.token', 'snap-token-123')
            ->assertJsonPath('data.client_key', 'SB-Mid-client-test');

        $payment = $pesanan->pembayaran->fresh();

        $this->assertNotNull($payment);
        $this->assertSame('snap-token-123', $payment->snap_token);
        $this->assertStringStartsWith($pesanan->kode_grup.'-', (string) $payment->midtrans_order_id);

        Http::assertSent(fn ($request) => $request['transaction_details']['gross_amount'] === 50000
            && $request['transaction_details']['order_id'] === $payment->midtrans_order_id);
    }

    public function test_charge_is_rejected_for_cash_and_other_users(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $cash = $this->pesanan($owner, 'cash');

        $this->withToken($owner->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => $cash->kode_grup])
            ->assertStatus(422);

        $qris = $this->pesanan($other);

        $this->withToken($owner->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => $qris->kode_grup])
            ->assertStatus(404);
    }

    public function test_charge_reports_missing_configuration_clearly(): void
    {
        config(['midtrans.server_key' => null]);

        $user = User::factory()->create();
        $pesanan = $this->pesanan($user);

        $this->withToken($user->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => $pesanan->kode_grup])
            ->assertStatus(503)
            ->assertJsonPath('success', false);
    }

    public function test_valid_webhook_marks_payment_as_paid_and_is_idempotent(): void
    {
        $user = User::factory()->create();
        $pesanan = $this->pesanan($user);
        $payment = $pesanan->pembayaran;

        $payment->update(['midtrans_order_id' => 'GRP-TEST-1-123']);

        $payload = $this->webhookPayload($payment);

        $this->postJson('/api/v1/payments/midtrans/webhook', $payload)->assertOk();
        $this->postJson('/api/v1/payments/midtrans/webhook', $payload)->assertOk();

        $this->assertDatabaseHas('pembayarans', [
            'id' => $payment->id,
            'status_pembayaran' => 'paid',
            'transaction_id' => 'trx-test-1',
            'payment_type' => 'qris',
        ]);

        $this->assertNotNull($payment->fresh()->tanggal_bayar);
        $this->assertSame(1, $pesanan->statusHistories()->count());
    }

    public function test_webhook_with_invalid_signature_is_rejected(): void
    {
        $user = User::factory()->create();
        $pesanan = $this->pesanan($user);
        $payment = $pesanan->pembayaran;

        $payment->update(['midtrans_order_id' => 'GRP-TEST-1-123']);

        $payload = $this->webhookPayload($payment);
        $payload['signature_key'] = 'palsu';

        $this->postJson('/api/v1/payments/midtrans/webhook', $payload)->assertStatus(403);

        $this->assertDatabaseHas('pembayarans', [
            'id' => $payment->id,
            'status_pembayaran' => 'pending',
        ]);
    }

    public function test_sync_updates_status_from_midtrans(): void
    {
        $user = User::factory()->create();
        $pesanan = $this->pesanan($user);
        $payment = $pesanan->pembayaran;

        $payment->update(['midtrans_order_id' => 'GRP-TEST-1-123']);

        Http::fake([
            'https://api.sandbox.midtrans.com/v2/*' => Http::response([
                'order_id' => 'GRP-TEST-1-123',
                'transaction_status' => 'settlement',
                'fraud_status' => 'accept',
                'status_code' => '200',
                'transaction_id' => 'trx-sync-1',
                'payment_type' => 'qris',
            ]),
        ]);

        $this->withToken($user->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/sync', ['kode_grup' => $pesanan->kode_grup])
            ->assertOk()
            ->assertJsonPath('data.paid', true)
            ->assertJsonPath('data.status_pembayaran', 'paid');

        $this->assertDatabaseHas('pembayarans', [
            'id' => $payment->id,
            'status_pembayaran' => 'paid',
        ]);
    }
}
```

---

### 9.10 `frontend/src/api/payments.ts` — BUAT BARU

```ts
import { apiClient } from './client';
import type { ApiResponse } from '../types/api';

export interface SnapCharge {
  token: string;
  redirect_url: string;
  client_key: string;
  snap_js_url: string;
  gross_amount: number;
}

export interface PaymentSyncResult {
  status_pembayaran: 'pending' | 'paid' | 'failed' | 'expired';
  payment_type: string | null;
  paid: boolean;
}

/** Membuat transaksi Midtrans untuk seluruh pesanan dalam satu kode grup. */
export async function chargePayment(kodeGrup: string): Promise<SnapCharge> {
  const { data } = await apiClient.post<ApiResponse<SnapCharge>>('/orders/payment/charge', {
    kode_grup: kodeGrup,
  });

  return data.data;
}

/** Meminta backend menanyakan status terbaru ke Midtrans lalu menyimpannya. */
export async function syncPayment(kodeGrup: string): Promise<PaymentSyncResult> {
  const { data } = await apiClient.post<ApiResponse<PaymentSyncResult>>('/orders/payment/sync', {
    kode_grup: kodeGrup,
  });

  return data.data;
}
```

---

### 9.11 `frontend/src/lib/midtrans.ts` — BUAT BARU

```ts
export interface SnapPayResult {
  order_id?: string;
  transaction_status?: string;
  status_code?: string;
  status_message?: string;
}

export interface SnapCallbacks {
  onSuccess?: (result: SnapPayResult) => void;
  onPending?: (result: SnapPayResult) => void;
  onError?: (result: SnapPayResult) => void;
  onClose?: () => void;
}

interface SnapInstance {
  pay: (token: string, callbacks?: SnapCallbacks) => void;
}

declare global {
  interface Window {
    snap?: SnapInstance;
  }
}

let loading: Promise<SnapInstance> | null = null;

/**
 * Memuat snap.js sekali saja, lalu mengembalikan instance `window.snap`.
 * Client Key dikirim backend lewat endpoint charge, jadi tidak perlu env frontend.
 */
export function loadSnap(scriptUrl: string, clientKey: string): Promise<SnapInstance> {
  if (window.snap) return Promise.resolve(window.snap);
  if (loading) return loading;

  loading = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-eatersive-snap]');
    const script = existing ?? document.createElement('script');

    script.src = scriptUrl;
    script.dataset.clientKey = clientKey;
    script.dataset.eatersiveSnap = 'true';
    script.async = true;

    script.onload = () => {
      if (window.snap) {
        resolve(window.snap);
        return;
      }

      loading = null;
      reject(new Error('snap.js dimuat tetapi window.snap tidak tersedia.'));
    };

    script.onerror = () => {
      loading = null;
      reject(new Error('Gagal memuat snap.js dari Midtrans.'));
    };

    if (!existing) document.body.appendChild(script);
  });

  return loading;
}
```

---

### 9.12 `frontend/src/pages/user/PembayaranPage.tsx` — EDIT

**a. Tambahkan dua import** setelah import `createOrder`:

```ts
import { chargePayment, syncPayment } from '../../api/payments';
import { loadSnap } from '../../lib/midtrans';
```

**b. Tambahkan fungsi `startOnlinePayment`** di dalam komponen, tepat sebelum `async function confirmBooking()`:

```ts
  async function startOnlinePayment(kodeGrup: string, orderId: number) {
    try {
      const charge = await chargePayment(kodeGrup);
      const snap = await loadSnap(charge.snap_js_url, charge.client_key);

      snap.pay(charge.token, {
        onSuccess: async () => {
          try {
            await syncPayment(kodeGrup);
          } catch (syncError) {
            console.error('Gagal menyinkronkan status pembayaran:', syncError);
          }

          navigate(`/konfirmasi-pesanan?order=${orderId}`);
        },
        onPending: () => navigate(`/konfirmasi-pesanan?order=${orderId}&payment=pending`),
        onError: (result) => {
          window.sessionStorage.setItem(
            'eatersive-checkout-warning',
            `Pembayaran gagal: ${result.status_message ?? 'silakan coba lagi dari halaman konfirmasi.'}`,
          );
          navigate(`/konfirmasi-pesanan?order=${orderId}&payment=failed`);
        },
        onClose: () => {
          window.sessionStorage.setItem(
            'eatersive-checkout-warning',
            'Jendela pembayaran ditutup sebelum selesai. Pesanan tersimpan; lanjutkan pembayaran dari halaman konfirmasi.',
          );
          navigate(`/konfirmasi-pesanan?order=${orderId}&payment=pending`);
        },
      });
    } catch (error) {
      window.sessionStorage.setItem(
        'eatersive-checkout-warning',
        `Pembayaran belum dapat dimulai: ${getApiErrorMessage(error)}`,
      );
      navigate(`/konfirmasi-pesanan?order=${orderId}&payment=pending`);
    }
  }
```

**c. Ganti bagian akhir `confirmBooking`.** Cari potongan ini:

```ts
      navigate(`/konfirmasi-pesanan?order=${first.id}`);
    } catch (error) {
```

Ganti menjadi:

```ts
      if (paymentMethod === 'cash') {
        navigate(`/konfirmasi-pesanan?order=${first.id}`);
        return;
      }

      await startOnlinePayment(groupCode, first.id);
    } catch (error) {
```

**d. Perbaiki teks yang menyesatkan.** Ganti:

```tsx
<small>Scan QRIS, terverifikasi otomatis</small>
```

menjadi:

```tsx
<small>QRIS, e-wallet, dan transfer bank — diproses Midtrans</small>
```

Lalu ganti paragraf catatan:

```tsx
<p>
  Pembayaran QRIS terverifikasi otomatis. Pembayaran cash dicatat manual oleh
  owner saat pelunasan.
</p>
```

menjadi:

```tsx
<p>
  Pembayaran QRIS, e-wallet, dan transfer bank diverifikasi otomatis lewat
  Midtrans. Pembayaran cash dicatat manual oleh owner saat pelunasan.
</p>
```

---

### 9.13 `frontend/src/pages/user/KonfirmasiPesananPage.tsx` — EDIT

**a. Tambahkan import** setelah import `formatCurrency`:

```ts
import { chargePayment, syncPayment } from '../../api/payments';
import { loadSnap } from '../../lib/midtrans';
```

**b. Tambahkan state** setelah state `message`:

```ts
  const [reloadKey, setReloadKey] = useState(0);
  const [paying, setPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
```

**c. Tambahkan `reloadKey` ke dependency effect** yang memuat pesanan. Cari:

```ts
  }, [orderId]);
```

Ganti menjadi:

```ts
  }, [orderId, reloadKey]);
```

**d. Tambahkan nilai turunan** setelah `const photos = ...`:

```ts
  const payment = order?.pembayaran;
  const canPayOnline =
    Boolean(order?.kode_grup) &&
    payment?.status_pembayaran !== 'paid' &&
    ['qris', 'va', 'ewallet'].includes(payment?.metode_pembayaran ?? '');
```

**e. Tambahkan handler** setelah `handleShare`:

```ts
  async function handlePayNow() {
    const groupCode = order?.kode_grup;

    if (!groupCode || paying) return;

    setPaying(true);
    setPaymentMessage('');

    try {
      const charge = await chargePayment(groupCode);
      const snap = await loadSnap(charge.snap_js_url, charge.client_key);

      snap.pay(charge.token, {
        onSuccess: async () => {
          try {
            await syncPayment(groupCode);
          } catch (syncError) {
            console.error('Gagal menyinkronkan status pembayaran:', syncError);
          }

          setReloadKey((key) => key + 1);
          setPaying(false);
        },
        onPending: () => {
          setPaymentMessage('Pembayaran masih menunggu penyelesaian.');
          setPaying(false);
        },
        onError: (result) => {
          setPaymentMessage(result.status_message ?? 'Pembayaran gagal. Silakan coba lagi.');
          setPaying(false);
        },
        onClose: () => {
          setPaymentMessage('Jendela pembayaran ditutup sebelum selesai.');
          setPaying(false);
        },
      });
    } catch (error) {
      setPaymentMessage(getApiErrorMessage(error));
      setPaying(false);
    }
  }
```

**f. Tambahkan tombol** sebagai anak pertama dari `<div className="primary-actions">`:

```tsx
            {canPayOnline && (
              <button className="button" type="button" disabled={paying} onClick={handlePayNow}>
                {paying ? 'Membuka pembayaran…' : 'Bayar Sekarang'}
              </button>
            )}
```

**g. Tambahkan pesan status pembayaran** tepat setelah `<p className="tracking-message" ...>{message}</p>`:

```tsx
          {canPayOnline && (
            <p className="tracking-message" role="status" aria-live="polite">
              {paymentMessage ||
                'Pembayaran belum selesai. Klik "Bayar Sekarang" untuk melanjutkan.'}
            </p>
          )}
```

Tidak ada perubahan CSS: tombol memakai kelas `.button` yang sudah ada.

---

### 9.14 `frontend/.env.example` — TIDAK PERLU DIUBAH

Client Key dikirim backend lewat respons `charge`, jadi tidak ada env frontend baru.

---

## 10. Urutan pengerjaan yang disarankan

1. Buat/edit file backend **9.1–9.8**.
2. Jalankan `cd backend && php artisan config:clear && php artisan migrate`.
3. Buat tes **9.9**, lalu jalankan `php artisan test --filter=MidtransPaymentTest`.
4. Buat file frontend **9.10–9.11**, lalu edit **9.12–9.13**.
5. Jalankan `cd frontend && npm run typecheck`.
6. Isi kunci sandbox di `backend/.env`, jalankan backend + frontend, lalu uji sesuai **Langkah 6**.

Kalau semua tes backend hijau tetapi popup tetap gagal, hampir selalu penyebabnya kunci `.env` belum terisi atau `php artisan config:clear` belum dijalankan.
