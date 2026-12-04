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
    | Fallback di bawah adalah key SANDBOX khusus demo, supaya pembayaran tetap
    | jalan di VPS yang .env-nya belum diisi. Nilai di .env selalu menang.
    | JANGAN menaruh key production di sini.
    |
    */

    'server_key' => env('MIDTRANS_SERVER_KEY', 'SB-Mid-server-oFcqVVn~kp9p_VfdvcCgrhYE'),

    'client_key' => env('MIDTRANS_CLIENT_KEY', 'SB-Mid-client-h4Vl~42l4fk8roAz2zr.Wsx_'),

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
