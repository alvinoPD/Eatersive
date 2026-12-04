<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Akun Owner
    |--------------------------------------------------------------------------
    |
    | Dipakai oleh Database\Seeders\OwnerUserSeeder untuk membuat / mempromosikan
    | akun owner. Halaman /owner membutuhkan kolom users.role = "admin".
    | Nilainya dibaca dari .env agar tidak ada kredensial di dalam repository.
    |
    */

    'name' => env('OWNER_NAME', 'Admin EaterSive'),
    'email' => env('OWNER_EMAIL', 'owner@eatersive.id'),
    'password' => env('OWNER_PASSWORD'),
    'reset_password' => env('OWNER_RESET_PASSWORD', false),
];
