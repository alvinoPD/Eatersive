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
<<<<<<< HEAD
        // User::factory(10)->create();

        User::firstOrCreate(
            ['email' => 'test@example.com'],
            ['name' => 'Test User', 'password' => 'password'],
        );

=======
>>>>>>> b97ca6a8bd2a7e3ee1c0426084d80cdfa974b3d5
        $this->call(OwnerUserSeeder::class);
    }
}
