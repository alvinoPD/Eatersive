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
