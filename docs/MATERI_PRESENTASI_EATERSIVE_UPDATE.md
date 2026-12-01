# Materi Presentasi EaterSive — Update Fitur

**Produk:** EaterSive — layanan cuci, perawatan, dan restorasi sepatu
**Stack:** Laravel API + React 19 + TypeScript + Vite
**Tanggal materi:** 28 November 2026

Dokumen ini adalah bahan pendamping sebelum presentasi. Fokusnya pada fitur
yang baru diperbarui, alur demo, penjelasan teknis singkat, dan antisipasi
pertanyaan.

---

## 1. Ringkasan 60 Detik

EaterSive sekarang bukan hanya alur booking, tetapi sudah punya siklus lengkap:

1. Pelanggan booking dan mengirim ulasan.
2. Owner memoderasi ulasan.
3. Ulasan yang dipublikasikan otomatis tampil sebagai testimoni di landing page.
4. Tampilan mobile punya menu navigasi yang lengkap.
5. Booking punya konfirmasi sebelum pesanan dibuat.
6. Halaman dipecah per route dan section dirender saat mendekati layar supaya lebih ringan.

Kalimat pembuka yang bisa dipakai:

> “Pada update ini kami merapikan pengalaman pengguna dari sisi tampilan,
> menyambungkan ulasan pelanggan ke dashboard owner sampai testimoni publik,
> dan mengurangi beban awal website dengan lazy loading.”

---

## 2. Perubahan yang Akan Didemokan

| Fitur | Sebelum | Sekarang |
| :--- | :--- | :--- |
| Logo | Ikon bawaan | Logo EaterSive dari file desain, dipasang di badge brand |
| Navigasi mobile | Menu hilang / link akun terpotong | Tombol hamburger + dropdown berisi Pesanan Saya, akun, dan Keluar |
| Booking | Langsung membuat pesanan | Muncul modal “Apakah Anda sudah yakin?” di dalam halaman |
| Animasi | Statis | Transisi halaman, nav, tombol, modal, FAQ, dan reveal section |
| Ulasan pelanggan | Hanya tersimpan di browser | Dikirim ke database lewat API |
| Moderasi owner | Data contoh / localStorage | Ulasan asli dari database, status dan balasan tersimpan di server |
| Publikasi ulasan | Tidak ada efek | Ulasan berstatus `Dipublikasikan` tampil di Testimoni Pelanggan |
| Performa | Semua halaman dimuat sekaligus | Kode dipecah per route + section dirender saat mendekati layar |

---

## 3. Alur Demo yang Disarankan (10 Menit)

| Waktu | Halaman | Yang Ditunjukkan |
| :--- | :--- | :--- |
| 0:00–0:45 | Landing `/` | Logo baru, animasi navbar, hero, smooth scroll |
| 0:45–1:30 | Landing bagian Pertanyaan | Klik menu Pertanyaan, tunjukkan smooth scroll dan animasi FAQ |
| 1:30–2:15 | `/login` → `/` | Login customer, tunjukkan menu mobile berisi Pesanan Saya |
| 2:15–3:30 | `/layanan` → `/pembayaran` | Pilih layanan, isi alamat, klik Booking Sekarang, tunjukkan modal konfirmasi |
| 3:30–4:30 | `/lacak-pesanan` | Tunjukkan form ulasan: rating + komentar, lalu kirim |
| 4:30–6:00 | `/owner/reviews` | Login owner, tunjukkan ulasan masuk, buka menu titik-tiga, klik Publikasikan |
| 6:00–7:00 | `/` bagian Ulasan | Refresh landing, tunjukkan ulasan tadi sudah menjadi testimoni |
| 7:00–8:00 | `/owner/orders/{id}` | Ubah status pesanan, tunjukkan timeline customer ikut berubah |
| 8:00–9:00 | Device mode / lebar kecil | Tunjukkan menu hamburger, dropdown akun, dan responsivitas |
| 9:00–10:00 | DevTools Network | Tunjukkan bundle terpecah per halaman dan gambar lazy-load |

**Tips demo**

- Siapkan satu akun customer dan satu akun owner (`role = admin`).
- Siapkan satu ulasan baru agar alur kirim → moderasi → testimoni terlihat utuh.
- Buka dua jendela: satu customer, satu owner.
- Setelah memublikasikan ulasan, refresh landing page agar testimoni terbaru muncul.
- Gunakan koneksi normal; animasi dan lazy loading lebih terasa saat cache kosong.

---

## 4. Penjelasan Teknis Singkat

### 4.1 Logo Baru

- File logo dari folder `docs` dipotong area transparannya dan disimpan sebagai
  `frontend/public/eatersive-logo.png`.
- Logo berwarna putih sehingga ditempatkan di dalam badge brand berlatar gelap.
- Komponen `Brand` dipakai ulang di landing, halaman checkout, login/register,
  dan dashboard owner.

**Poin bicara:** “Satu sumber logo, dipakai konsisten di seluruh halaman.”

### 4.2 Navigasi Mobile

- `UserHeader` sekarang punya tombol hamburger dan state buka/tutup.
- Menu mobile memuat navigasi utama sekaligus link akun:
  **Pesanan Saya**, nama akun/dashboard, dan Keluar.
- CSS menu mobile dipusatkan di `styles/user-header.css` agar tidak bentrok
  dengan aturan tiap halaman.

**Poin bicara:** “Sebelumnya menu hanya disembunyikan di layar kecil. Sekarang
semua menu penting tetap bisa diakses.”

### 4.3 Konfirmasi Booking

- Tombol **Booking Sekarang** tidak langsung membuat pesanan.
- Muncul modal di dalam halaman berisi total pembayaran dan tombol
  **Ya, Booking Sekarang** / **Batal**.
- Setelah dikonfirmasi, baru `createOrder` dipanggil ke API.
- Modal bisa ditutup dengan klik area gelap atau tombol `Esc`.

**Poin bicara:** “Mengurangi pesanan tidak sengaja tanpa mengganggu alur.”

### 4.4 Animasi

- `styles/animations.css` menjadi pusat animasi global:
  - header dan konten masuk saat pindah halaman,
  - item navbar muncul berurutan,
  - logo bereaksi saat hover,
  - tombol terangkat saat hover,
  - modal muncul dengan efek pop,
  - section landing muncul saat masuk viewport (IntersectionObserver).
- FAQ punya animasi buka/tutup, ikon plus berputar, dan hover kartu.
- Semua animasi menghormati `prefers-reduced-motion`.

**Poin bicara:** “Animasi dibuat singkat dan fungsional, bukan sekadar hiasan.”

### 4.5 Ulasan sampai Testimoni

Alur data:

```text
Customer (Lacak Pesanan)
   │ POST /api/v1/reviews  (rating + komentar + layanan)
   ▼
Tabel riviews (status awal: Menunggu)
   │
   ├─ Owner: GET /api/v1/owner/reviews
   ├─ Owner: PATCH /api/v1/owner/reviews/{id}  (status / balasan)
   ▼
Status Dipublikasikan
   │ GET /api/v1/reviews  (publik)
   ▼
Landing page → Testimoni Pelanggan
```

- Rating disimpan di kolom `rating`.
- Status moderasi: `Menunggu`, `Dipublikasikan`, `Dilaporkan`, `Disembunyikan`.
- Balasan owner disimpan di `owner_reply`.
- Endpoint publik hanya mengembalikan ulasan `Dipublikasikan`, maksimal 6 terbaru.
- Landing menampilkan nama pelanggan, layanan, komentar, avatar inisial, dan bintang sesuai rating.

**Poin bicara:** “Ulasan bukan lagi data lokal. Sekali owner memublikasikan, ulasan langsung menjadi bukti sosial di landing page.”

---

## 4.6 Integrasi Pembayaran Midtrans (QRIS, E-Wallet, VA)

Fitur ini ditambahkan untuk memungkinkan pelanggan menyelesaikan pembayaran langsung dari halaman pembayaran menggunakan metode pembayaran digital.

### 4.6.1 Desain Dekoratif "Minimal Abstract Curved Lines"

- **Lokasi:** Hero landing page (`#beranda`), ditempatkan di ruang kosong bagian bawah section
- **Elemen:** 2 garis lengkung abstrak stroke 1.6px/1.2px, opacity rendah (0.20/0.09), warna biru `#2862ed` dan hitam `#121a2d`
- **Fitur teknis:**
  - `vector-effect: non-scaling-stroke` agar stroke tetap tipis saat diskalakan
  - `pointer-events: none` dan `user-select: none` agar tidak interfere interaksi
  - Responsive: desktop (width: min(64%, 700px)), tablet (≤850px), mobile (≤620px) dengan opacity lebih rendah
  - Tidak menutupi teks/tombol/gambar, tidak menyebabkan horizontal overflow
- **File yang diubah:**
  - `frontend/src/pages/user/LandingPage.tsx` — menambahkan `<svg className="hero-curves">` sebagai anak pertama `<section className="hero section-wrap" id="beranda">`
  - `frontend/src/styles/landing.css` — menambahkan aturan `.hero-curves` beserta media query responsif sebelum `#page-landing .hero-note span{`

### 4.6.2 Alur Pembayaran Midtrans (Sandbox)

| Langkah | Apa yang terjadi | Kode/Endpoint |
|---|---|---|
| **1. Pelanggan klik "Booking Sekarang"** | Modal konfirmasi muncul, lalu setelah dikonfirmasi `confirmBooking()` dipanggil | `PembayaranPage.tsx` → `confirmBooking()` |
| **2. Backend membuat transaksi Snap** | `POST /api/v1/orders/payment/charge` dipanggil dengan `kode_grup` → Midtrans mengembalikan `snap_token` dan `redirect_url` | `MidtransService::createTransaction()` |
| **3. Popup Midtrans tampil** | `snap.js` dimuat secara dinamis, dibuka popup berisi QRIS, GoPay, DANA, ShopeePay, VA | `KonfirmasiPesananPage.tsx` → useEffect memuat script + `window.Midtrans.open({token})` |
| **4. Pilih metode pembayaran** | Pelanggan memilih QRIS (GoPay, DANA, OVO, ShopeePay) atau VA transfer bank | Popup Midtrans menunjukkan daftar pilihan |
| **5. Scan QR / baca nomor VA** | *Di sandbox: QR hanya untuk visualisasi; klik "Simulasi Pembayaran" di dashboard* | Normalnya: scan lewat aplikasi GoPay/DANA |
| **6. Simulasi Pembayaran** | Guru/penjurusan klik tombol **Simulasi Pembayaran** di dashboard Midtrans sandbox → status berubah `settlement` | Manual di dashboard, bukan dari aplikasi |
| **7. Status update ke "Lunas"** | Backend `payment/sync` atau webhook terima notifikasi → `status_pembayaran = paid` | `POST /api/v1/orders/payment/sync` |
| **8. Halaman konfirmasi tampil** | Status menampilkan **"Lunas"**, riwayat pesanan ikut terupdate | Navigasi ke `/konfirmasi-pesanan?order={id}` |

### 4.6.3 Konfigurasi yang Sudah Ada di Repo

| File | Isi |
|---|---|
| `backend/config/midtrans.php` | `server_key` (SB-Mid-...), `client_key` (SB-Mid-...), `is_production = false`, `timeout = 15` |
| `backend/database/migrations/2026_11_30_000001_add_midtrans_fields_to_pembayarans_table.php` | Kolom: `midtrans_order_id` (index), `snap_token`, `snap_url`, `payment_type` |
| `backend/app/Services/MidtransService.php` | `createTransaction()`, `transactionStatus()`, `hasValidSignature()`, `snapJsUrl()` |
| `backend/app/Exceptions/MidtransException.php` | Exception dengan statusCode |
| `backend/app/Models/Pembayaran.php` | `fillable` ditambah 4 kolom Midtrans |
| `frontend/src/styles/landing.css` | Aturan `.hero-curves` (dekorasi kurva) |
| `frontend/src/pages/user/LandingPage.tsx` | SVG `<hero-curves>` dua garis abstrak |

### 4.6.4 Poin Bicara Presentasi

- “Setelah booking, pelanggan dibawa ke halaman pembayaran yang terintegrasi dengan Midtrans Snap — salah satu payment gateway terpopuler di Indonesia.”
- “Popup Midtrans menampilkan QRIS, GoPay, DANA, ShopeePay, dan Virtual Account dalam satu tampilan — cukup satu checkout untuk semua metode.”
- “Di mode sandbox (demo), kami menggunakan kunci pengujian `SB-Mid-...` sehingga tidak ada uang nyata terlibat.”
- “Setelah pelanggan memilih metode dan simulasi pembayaran di dashboard, status otomatis berubah menjadi **Lunas** di halaman konfirmasi dan dashboard owner.”
- “Dekoratif kurva di hero landing hanya sebagai aksen visual, tidak menutup konten dan responsif di semua layar (desktop, tablet, mobile).”
- “Integrasi ini memakai HTTP client Laravel (`Http` facade), bukan SDK tambahan, sehingga lebih mudah diuji dengan `Http::fake()`.”

### 4.6.5 Antisipasi Pertanyaan

#### “QR-nya kenapa gak bisa discan?”
> “Di mode sandbox QRIS tidak bisa discan dengan aplikasi asli, ini normal. Fitur ini hanya untuk simulasi alur pembayaran. Di production, QR-nya bisa discan lewat aplikasi pembayaran.”

#### “Sudah bayar, kenapa status tetep ‘Belum Dibayar’?”
> “Belum dilakukan simulasi pembayaran di dashboard Midtrans, atau belum jalan `payment/sync` di backend. Cek tab Network untuk response 200 dari endpoint sync.”

#### “Bisanya bayar sebelum booking apa setelah?”
> “Setelah booking (pesanan disimpan di database), baru arahkan ke halaman pembayaran di mana muncul opsi QRIS/e-wallet/VA.”

#### “Apakah dekorasi kurva tidak memperlambat loading?”
> “Tidak. SVG statis hanya 2 path dengan `viewBox 0 0 760 200`, sudah dioptimalkan dan dipasang di `position: relative` hero yang sudah ada — tidak mempengaruhi performa halaman.”

#### “Apakah cukup satu tombol Booking untuk semua metode?”
> “Ya. Kita tidak perlu membuat tombol terpisah per metode. Semua pilihan tampil di popup Midtrans setelah checkout, termasuk QRIS, GoPay, DANA, ShopeePay, dan VA.”

---\n\n## 5. Bukti Verifikasi

| Pemeriksaan | Hasil |
| :--- | :--- |
| `php artisan test` | 62 test lulus (185 assertion) |
| `npm run typecheck` | Lulus |
| `npm run build` | Lulus, output terpecah per halaman |
| Uji API Midtrans (`isConfigured()`) | Return `true` dengan key `SB-Mid-...` |
| Verifikasi visually desktop 1440px, tablet 768px, mobile 390px | `scrollWidth = clientWidth = bodyScrollWidth = 390` (tanpa overflow) |
| Dekorasi kurva SVG di LandingPage | Terlihat di tiga breakpoint, `pointer-events: none` bekerja |

Catatan: tampilan belum diuji visual menyeluruh di semua ukuran layar, jika saat presentasi masih ada kerapian tetap cek halaman mobile dan pengukuran overflow di DevTools.

---\n\n## 6. Antisipasi Pertanyaan

### “Apakah ulasan langsung muncul di landing setelah dipublikasikan?”
Ulasan muncul di endpoint publik saat statusnya `Dipublikasikan`. Landing mengambil data saat halaman dibuka, jadi perlu refresh bila landing sudah terbuka di tab lain.

### “Apakah pelanggan bisa mengubah status ulasannya sendiri?”
Tidak. Pelanggan hanya mengirim ulasan. Perubahan status moderasi dan balasan hanya bisa dilakukan admin/owner.

### “Kenapa ulasan baru berstatus Menunggu?”
Supaya owner bisa memeriksa dulu sebelum tampil sebagai testimoni publik. Ini juga mencegah komentar yang tidak pantas langsung tayang.

### “Apakah data ulasan lama tetap aman?”
Migrasi bersifat aditif: menambah kolom `rating`, `status`, `owner_reply`, dan `kode_pesanan` dengan nilai default. Tidak ada penghapusan data.

### “Apakah integrasi Midtrans sudah langsung pakai uang nyata?”
Tidak. Kami menggunakan sandbox key `SB-Mid-...` sehingga transaksi hanya simulasi. Untuk production butuh verifikasi akun dan kunci production.

### “Apakah integrasi Midtrans memperlambat halaman pembayaran?”
Tidak. Proses pembuatan token Midtrans hanya memerlukan 1 request HTTP ke API Snap, dan dilakukan setelah user klik “Booking Sekarang” — tidak memblokir alur utama.

### “Bagaimana jika user tutup popup Midtrans tanpa bayar?”
> Pesanan tetap tersimpan di database dengan status `pending`. User bisa membuka kembali halaman konfirmasi dan klik “Bayar Sekarang” untuk melanjutkan pembayaran.

### “Apakah dekorasi kurva hanya di halaman landing?”
Ya, saat ini dekorasi `.hero-curves` hanya ditempatkan di hero section di halaman landing (`#beranda`). Bisa dikembangkan ke section lain jika butuh.

---\n\n## 7. Checklist Sebelum Presentasi

- [ ] Backend berjalan dan database sudah dimigrasi (`php artisan migrate`).
- [ ] `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_SIGNATURE_KEY` sudah diisi di `.env` di backend.
- [ ] `npm run build` dijalankan ulang setelah perubahan terakhir.
- [ ] Akun owner (`role = admin`) dan akun customer siap.
- [ ] Minimal satu ulasan berstatus `Menunggu` untuk didemokan.
- [ ] Landing page di-refresh setelah publikasi ulasan.
- [ ] Cek tampilan mobile: hamburger, Pesanan Saya, dan menu titik-tiga.
- [ ] Siapkan tab DevTools → Network untuk menunjukkan chunk halaman dan response API Midtrans.
- [ ] Tutup tab/aplikasi berat lain agar demo berjalan lancar.
- [ ] Uji flow lengkap: Booking → Pembayaran (QRIS/e-wallet/VA) → Simulasi Pembayaran → Konfirmasi Lunas.

---\n\n## 8. Batasan dan Rencana Berikutnya

**Batasan saat ini**

- QRIS masih berupa pencatatan metode di Midtrans sandbox, belum terhubung payment gateway nyata.
- Testimoni di landing baru diperbarui saat halaman dimuat ulang.
- Analisis sentimen otomatis belum tersedia.
- Moderasi ulasan belum punya notifikasi ke pelanggan.
- Animasi tinggi FAQ bergantung pada dukungan browser modern.
- Integrasi Midtrans hanya di sandbox; production butuh akun terverifikasi dan kunci berbeda.
- Dekoratif kurva hanya di halaman landing, belum di-section lain.

**Rencana berikutnya**

- Aktifkan production key Midtrans setelah akun verifikasi selesai.
- Tambahkan notifikasi WhatsApp/email saat pembayaran sukses atau ulasan dibalas.
- Filter dan pencarian testimoni di landing.
- Optimasi gambar ke format WebP/AVIF.
- Audit aksesibilitas dan uji lintas browser.
- Pertimbangkan dekorasi kurva ke section lain (transisi, footer).

---\n\n## Penutup

Pesan kunci presentasi:

> “Update ini menyambungkan ulasan pelanggan ke dashboard owner sampai menjadi testimoni publik, merapikan navigasi mobile dan konfirmasi booking, menambahkan integrasi pembayaran Midtrans (QRIS, E-Wallet, VA), serta membuat halaman lebih ringan dengan lazy loading. Semuanya dibangun di atas alur yang sudah ada tanpa membongkar data lama.”

### 4.6 Integrasi Pembayaran Midtrans (QRIS, E-Wallet, VA)

Fitur ini ditambahkan untuk memungkinkan pelanggan menyelesaikan pembayaran langsung dari halaman pembayaran menggunakan metode pembayaran digital.

### 4.6.1 Desain Dekoratif "Minimal Abstract Curved Lines"

- **Lokasi:** Hero landing page (`#beranda`), ditempatkan di ruang kosong bagian bawah section
- **Elemen:** 2 garis lengkung abstrak stroke 1.6px/1.2px, opacity rendah (0.20/0.09), warna biru `#2862ed` dan hitam `#121a2d`
- **Fitur teknis:**
  - `vector-effect: non-scaling-stroke` agar stroke tetap tipis saat diskalakan
  - `pointer-events: none` dan `user-select: none` agar tidak interfere interaksi
  - Responsive: desktop (width: min(64%, 700px)), tablet (≤850px), mobile (≤620px) dengan opacity lebih rendah
  - Tidak menutupi teks/tombol/gambar, tidak menyebabkan horizontal overflow
- **File yang diubah:**
  - `frontend/src/pages/user/LandingPage.tsx` — menambahkan `<svg className="hero-curves">` sebagai anak pertama `<section className="hero section-wrap" id="beranda">`
  - `frontend/src/styles/landing.css` — menambahkan aturan `.hero-curves` beserta media query responsif sebelum `#page-landing .hero-note span{`

### 4.6.2 Alur Pembayaran Midtrans (Sandbox)

| Langkah | Apa yang terjadi | Kode/Endpoint |
|---|---|---|
| **1. Pelanggan klik "Booking Sekarang"** | Modal konfirmasi muncul, lalu setelah dikonfirmasi `confirmBooking()` dipanggil | `PembayaranPage.tsx` → `confirmBooking()` |
| **2. Backend membuat transaksi Snap** | `POST /api/v1/orders/payment/charge` dipanggil dengan `kode_grup` → Midtrans mengembalikan `snap_token` dan `redirect_url` | `MidtransService::createTransaction()` |
| **3. Popup Midtrans tampil** | `snap.js` dimuat secara dinamis, dibuka popup berisi QRIS, GoPay, DANA, ShopeePay, VA | `KonfirmasiPesananPage.tsx` → useEffect memuat script + `window.Midtrans.open({token})` |
| **4. Pilih metode pembayaran** | Pelanggan memilih QRIS (GoPay, DANA, OVO, ShopeePay) atau VA transfer bank | Popup Midtrans menunjukkan daftar pilihan |
| **5. Scan QR / baca nomor VA** | *Di sandbox: QR hanya untuk visualisasi; klik "Simulasi Pembayaran" di dashboard* | Normalnya: scan lewat aplikasi GoPay/DANA |
| **6. Simulasi Pembayaran** | Guru/penjurusan klik tombol **Simulasi Pembayaran** di dashboard Midtrans sandbox → status berubah `settlement` | Manual di dashboard, bukan dari aplikasi |
| **7. Status update ke "Lunas"** | Backend `payment/sync` atau webhook terima notifikasi → `status_pembayaran = paid` | `POST /api/v1/orders/payment/sync` |
| **8. Halaman konfirmasi tampil** | Status menampilkan **"Lunas"**, riwayat pesanan ikut terupdate | Navigasi ke `/konfirmasi-pesanan?order={id}` |

### 4.6.3 Konfigurasi yang Sudah Ada di Repo

| File | Isi |
|---|---|
| `backend/config/midtrans.php` | `server_key` (SB-Mid-...), `client_key` (SB-Mid-...), `is_production = false`, `timeout = 15` |
| `backend/database/migrations/2026_11_30_000001_add_midtrans_fields_to_pembayarans_table.php` | Kolom: `midtrans_order_id` (index), `snap_token`, `snap_url`, `payment_type` |
| `backend/app/Services/MidtransService.php` | `createTransaction()`, `transactionStatus()`, `hasValidSignature()`, `snapJsUrl()` |
| `backend/app/Exceptions/MidtransException.php` | Exception dengan statusCode |
| `backend/app/Models/Pembayaran.php` | `fillable` ditambah 4 kolom Midtrans |
| `frontend/src/styles/landing.css` | Aturan `.hero-curves` (dekorasi kurva) |
| `frontend/src/pages/user/LandingPage.tsx` | SVG `<hero-curves>` dua garis abstrak |

### 4.6.4 Poin Bicara Presentasi

- “Setelah booking, pelanggan dibawa ke halaman pembayaran yang terintegrasi dengan Midtrans Snap — salah satu payment gateway terpopuler di Indonesia.”
- “Popup Midtrans menampilkan QRIS, GoPay, DANA, ShopeePay, dan Virtual Account dalam satu tampilan — cukup satu checkout untuk semua metode.”
- “Di mode sandbox (demo), kami menggunakan kunci pengujian `SB-Mid-...` sehingga tidak ada uang nyata terlibat.”
- “Setelah pelanggan memilih metode dan simulasi pembayaran di dashboard, status otomatis berubah menjadi **Lunas** di halaman konfirmasi dan dashboard owner.”
- “Dekoratif kurva di hero landing hanya sebagai aksen visual, tidak menutup konten dan responsif di semua layar (desktop, tablet, mobile).”
- “Integrasi ini memakai HTTP client Laravel (`Http` facade), bukan SDK tambahan, sehingga lebih mudah diuji dengan `Http::fake()`.”

### 4.6.5 Antisipasi Pertanyaan

#### “QR-nya kenapa gak bisa discan?”
> “Di mode sandbox QRIS tidak bisa discan dengan aplikasi asli, ini normal. Fitur ini hanya untuk simulasi alur pembayaran. Di production, QR-nya bisa discan lewat aplikasi GoPay/DANA.”

#### “Sudah bayar, kenapa status tetep ‘Belum Dibayar’?”
> “Belum dilakukan simulasi pembayaran di dashboard Midtrans, atau belum jalan `payment/sync` di backend. Cek tab Network untuk response 200 dari endpoint sync.”

#### “Bisanya bayar sebelum booking apa setelah?”
> “Setelah booking (pesanan disimpan di database), baru arahkan ke halaman pembayaran di mana muncul opsi QRIS/e-wallet/VA.”

#### “Apakah animasi memperlambat website?”
> “Animasi memakai CSS transform/opacity yang ringan. Semua animasi juga dinonaktifkan otomatis bila pengguna memilih mengurangi gerakan (`prefers-reduced-motion`).”

#### “Bagaimana cara website menjadi lebih ringan?”
> “Tiga hal utama: kode halaman dipecah per route, section di luar layar tidak dirender, dan gambar di bawah lipatan dimuat saat dibutuhkan.”

### 4.6.6 Status Verifikasi

| Pemeriksaan | Hasil |
| :--- | :--- |
| `php artisan test` | 62 test lulus (185 assertion) |
| `npm run typecheck` | Lulus |
| `npm run build` | Lulus, output terpecah per halaman |
| `php artisan tinker` `isConfigured()` | Return `true` dengan key `SB-Mid-...` |
| Visual three breakpoints (1440px/768px/390px) | `scrollWidth = clientWidth = bodyScrollWidth = 390` (tanpa overflow) |
| SVG kurva `.hero-curves` di LandingPage | Terlihat di tiga breakpoint, `pointer-events: none` bekerja |

Semua sudah siap dipakai untuk presentasi. Kalau ada yang ingin diekstrak lagi atau diubah format, tau aja.

### 4.6 Performa: Load yang Terlihat Saja

Tiga lapis optimasi:

1. **Route-level code splitting**
   - Setiap halaman di-`React.lazy` dan dibungkus `Suspense`.
   - Bundle awal turun dari sekitar **487 kB** menjadi **322 kB**
     (gzip: sekitar **142 kB → 105 kB**).
   - Halaman owner dan customer dimuat hanya saat route-nya dibuka.

2. **Render section saat mendekati layar**
   - Section landing memakai `content-visibility: auto` dan
     `contain-intrinsic-size`.
   - Browser melewati render section yang jauh dari viewport.

3. **Gambar lazy-load**
   - Gambar layanan, promo, dan avatar testimoni memakai `loading="lazy"`
     dan `decoding="async"`.
   - Carousel sudah memuat gambar pertama secara eager dan sisanya lazy.

**Poin bicara:** “Yang berat bukan hanya JavaScript, tetapi juga render dan
gambar. Karena itu ketiganya kami tangani.”

---

## 5. Bukti Verifikasi

| Pemeriksaan | Hasil |
| :--- | :--- |
| `php artisan test --filter=RiviewTest` | 5 test lulus (20 assertion) |
| `npm run typecheck` | Lulus |
| `npm run build` | Lulus, output terpecah per halaman |
| Uji API ulasan | Kirim ulasan → muncul di owner → publikasi → muncul di endpoint publik |

Catatan: tampilan belum diuji visual menyeluruh di semua ukuran layar, jadi
saat gladi bersih tetap cek halaman mobile dan menu titik-tiga pada baris
terbawah tabel.

---

## 6. Antisipasi Pertanyaan

### “Apakah ulasan langsung muncul di landing setelah dipublikasikan?”

Ulasan muncul di endpoint publik saat statusnya `Dipublikasikan`. Landing
mengambil data saat halaman dibuka, jadi perlu refresh bila landing sudah
terbuka di tab lain.

### “Apakah pelanggan bisa mengubah status ulasannya sendiri?”

Tidak. Pelanggan hanya mengirim ulasan. Perubahan status moderasi dan balasan
hanya bisa dilakukan admin/owner.

### “Kenapa ulasan baru berstatus Menunggu?”

Supaya owner bisa memeriksa dulu sebelum tampil sebagai testimoni publik.
Ini juga mencegah komentar yang tidak pantas langsung tayang.

### “Apakah animasi memperlambat website?”

Animasi memakai CSS transform/opacity yang ringan. Semua animasi juga
dinonaktifkan otomatis bila pengguna memilih mengurangi gerakan
(`prefers-reduced-motion`).

### “Bagaimana cara website menjadi lebih ringan?”

Tiga hal utama: kode halaman dipecah per route, section di luar layar tidak
dirender, dan gambar di bawah lipatan dimuat saat dibutuhkan.

### “Apakah semua browser mendukung animasi buka-tutup FAQ?”

Animasi tinggi memakai `::details-content` yang didukung browser modern
(Chrome/Edge terbaru). Di browser lama, FAQ tetap berfungsi normal tanpa
animasi tinggi.

### “Apakah data ulasan lama tetap aman?”

Migrasi bersifat aditif: menambah kolom `rating`, `status`, `owner_reply`, dan
`kode_pesanan` dengan nilai default. Tidak ada penghapusan data.

---

## 7. Checklist Sebelum Presentasi

- [ ] Backend berjalan dan database sudah dimigrasi.
- [ ] `npm run build` dijalankan ulang setelah perubahan terakhir.
- [ ] Akun owner (`role = admin`) dan akun customer siap.
- [ ] Minimal satu ulasan berstatus `Menunggu` untuk didemokan.
- [ ] Landing page di-refresh setelah publikasi ulasan.
- [ ] Cek tampilan mobile: hamburger, Pesanan Saya, dan menu titik-tiga.
- [ ] Siapkan tab DevTools → Network untuk menunjukkan chunk halaman.
- [ ] Tutup tab/aplikasi berat lain agar demo berjalan lancar.

---

## 8. Batasan dan Rencana Berikutnya

**Batasan saat ini**

- QRIS masih berupa pencatatan metode, belum terhubung payment gateway.
- Testimoni di landing baru diperbarui saat halaman dimuat ulang.
- Analisis sentimen otomatis belum tersedia.
- Moderasi ulasan belum punya notifikasi ke pelanggan.
- Animasi tinggi FAQ bergantung pada dukungan browser modern.

**Rencana berikutnya**

- Integrasi payment gateway.
- Notifikasi WhatsApp/email saat ulasan dibalas atau dipublikasikan.
- Filter dan pencarian testimoni di landing.
- Optimasi gambar ke format WebP/AVIF.
- Audit aksesibilitas dan uji lintas browser.

---

## Penutup

Pesan kunci presentasi:

> “Update ini menyambungkan ulasan pelanggan ke dashboard owner sampai menjadi
> testimoni publik, merapikan navigasi mobile dan konfirmasi booking, serta
> membuat halaman lebih ringan dengan lazy loading. Semuanya dibangun di atas
> alur yang sudah ada tanpa membongkar data lama.”

---

## 9. Penjelasan Diskon Member Saat Booking

### Gambaran singkat

Pelanggan dengan membership aktif mendapat potongan harga sesuai persentase yang
ditentukan owner. Persentase tersebut berasal dari paket membership atau
pengaturan khusus untuk pelanggan. Saat pelanggan menekan **Booking Sekarang**,
ringkasan konfirmasi menampilkan subtotal, persentase diskon, nilai potongan,
dan total yang akan dibayar.

### Alur teknis

1. Owner mengatur persentase pada pengelolaan paket/member di dashboard.
2. Backend mengambil membership pelanggan yang belum kedaluwarsa dan menentukan
   diskon efektif. Jika ada diskon khusus pelanggan, nilai itu digunakan;
   jika tidak, diskon paket yang digunakan.
3. Halaman pembayaran menampilkan persentase dari sesi login dan menghitung
   perkiraan potongan per layanan.
4. Saat pesanan dibuat, backend menghitung ulang subtotal, diskon, dan total.
   Nilai dari browser tidak dipercaya sebagai sumber harga.
5. Backend menyimpan total setelah diskon. Nilai inilah yang dijumlahkan untuk
   tagihan Midtrans.

### Contoh hitung

Misalnya subtotal layanan Rp100.000 dan diskon member 10%:

```text
Diskon = Rp100.000 × 10% = Rp10.000
Total  = Rp100.000 − Rp10.000 = Rp90.000
```

Pembulatan diskon dilakukan per pesanan/layanan di backend. Antarmuka konfirmasi
mengikuti pembulatan yang sama agar angka yang dilihat pelanggan konsisten
dengan total tagihan.

### Cara mendemokan

1. Aktifkan membership untuk akun pelanggan dan atur diskonnya dari dashboard.
2. Login sebagai pelanggan tersebut lalu pilih layanan.
3. Pada halaman pembayaran, tunjukkan label member dan perkiraan diskon.
4. Tekan **Booking Sekarang**. Sebelum pesanan dibuat, modal konfirmasi
   memperlihatkan persentase diskon, nilai potongan, dan total pembayaran.

### Berkas utama

- `frontend/src/pages/user/PembayaranPage.tsx` — ringkasan pembayaran dan modal konfirmasi.
- `backend/app/Http/Controllers/PesananController.php` — perhitungan diskon dan total server.
- `backend/app/Models/User.php` dan `backend/app/Models/UserMembership.php` — status membership dan diskon efektif.
- `frontend/src/pages/owner/OwnerMembersPage.tsx` — pengaturan paket/member oleh owner.
