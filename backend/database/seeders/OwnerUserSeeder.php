<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Membuat akun owner default (role "admin") agar bisa dibuat ulang di
 * environment lain, misalnya VPS, tanpa memasukkan data lewat tinker.
 *
 * Kredensial diambil dari config auth.owner yang membaca OWNER_NAME,
 * OWNER_EMAIL, dan OWNER_PASSWORD (lihat .env.example).
 */
class OwnerUserSeeder extends Seeder
{
    public function run(): void
    {
        $owner = config('auth.owner');

        User::updateOrCreate(
            ['email' => $owner['email']],
            [
                'name' => $owner['name'],
                'password' => $owner['password'],
                'role' => 'admin',
                'email_verified_at' => now(),
            ],
        );
    }
}
