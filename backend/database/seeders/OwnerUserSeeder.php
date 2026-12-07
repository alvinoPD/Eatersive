<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/**
<<<<<<< HEAD
 * Membuat akun owner default (role "admin") agar bisa dibuat ulang di
 * environment lain, misalnya VPS, tanpa memasukkan data lewat tinker.
 *
 * Kredensial diambil dari config auth.owner yang membaca OWNER_NAME,
 * OWNER_EMAIL, dan OWNER_PASSWORD (lihat .env.example).
=======
 * Membuat / mempromosikan akun owner (kolom users.role = "admin") yang
 * dibutuhkan halaman /owner.
 *
 * Aman dijalankan berulang kali: akun dicari lewat email, role diperbarui
 * menjadi admin, dan password hanya ditimpa bila OWNER_RESET_PASSWORD=true.
 * Dipakai juga saat deploy (VPS) lewat `php artisan db:seed --class=OwnerUserSeeder`.
>>>>>>> b97ca6a8bd2a7e3ee1c0426084d80cdfa974b3d5
 */
class OwnerUserSeeder extends Seeder
{
    public function run(): void
    {
<<<<<<< HEAD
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
=======
        $email = trim((string) config('owner.email'));
        $name = (string) config('owner.name');
        $password = (string) config('owner.password');

        if ($email === '') {
            $this->command?->error('OWNER_EMAIL belum diisi. Akun owner dilewati.');

            return;
        }

        $user = User::query()->where('email', $email)->first();

        if ($user === null) {
            if ($password === '') {
                $this->command?->error(
                    "Akun owner {$email} belum ada. Isi OWNER_PASSWORD di .env lalu jalankan ulang seeder ini."
                );

                return;
            }

            User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'role' => 'admin',
                'email_verified_at' => now(),
            ]);

            $this->command?->info("Akun owner dibuat: {$email} (role: admin).");

            return;
        }

        $user->fill(['role' => 'admin']);

        if ($password !== '' && (bool) config('owner.reset_password')) {
            $user->password = $password;
            $this->command?->warn("Password {$email} diatur ulang dari OWNER_PASSWORD.");
        }

        $user->save();

        $this->command?->info("Akun {$email} sekarang berrole admin (owner).");
>>>>>>> b97ca6a8bd2a7e3ee1c0426084d80cdfa974b3d5
    }
}
