<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     *
     * Tidak membuat akun uji berpassword publik (dulu test@example.com /
     * password), karena perintah ini juga dijalankan di server produksi.
     * Akun owner dibuat dari OWNER_NAME / OWNER_EMAIL / OWNER_PASSWORD di .env.
     */
    public function run(): void
    {
        $this->call(OwnerUserSeeder::class);
    }
}
