<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Membuat akun owner default (role "admin") saat migrasi, supaya akun ikut
 * tersedia di environment lain (misalnya VPS) hanya dengan `php artisan
 * migrate` tanpa perlu menjalankan seeder manual.
 *
 * Kredensial diambil dari config auth.owner (OWNER_NAME, OWNER_EMAIL,
 * OWNER_PASSWORD). Jika email tersebut sudah ada, migrasi tidak mengubah
 * apa pun agar akun yang sudah dipakai tidak tertimpa.
 *
 * OwnerUserSeeder tetap bisa dipakai untuk membuat ulang/mengatur password.
 */
return new class extends Migration
{
    public function up(): void
    {
        $owner = config('auth.owner');
        $now = now();

        $alreadyExists = DB::table('users')
            ->where('email', $owner['email'])
            ->exists();

        if ($alreadyExists) {
            return;
        }

        DB::table('users')->insert([
            'name' => $owner['name'],
            'email' => $owner['email'],
            'password' => Hash::make($owner['password']),
            'role' => 'admin',
            'email_verified_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    /**
     * Akun owner tidak dihapus saat rollback agar data pengguna tidak hilang.
     */
    public function down(): void
    {
        //
    }
};
