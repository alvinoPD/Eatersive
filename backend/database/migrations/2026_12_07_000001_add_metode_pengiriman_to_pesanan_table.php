<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pesanan', 'metode_pengiriman')) {
            return;
        }

        Schema::table('pesanan', function (Blueprint $table) {
            // Null hanya untuk pesanan lama; pesanan baru wajib memilih pickup/delivery.
            $table->string('metode_pengiriman', 16)->nullable()->after('alamat');
        });
    }

    public function down(): void
    {
        if (! Schema::hasColumn('pesanan', 'metode_pengiriman')) {
            return;
        }

        Schema::table('pesanan', function (Blueprint $table) {
            $table->dropColumn('metode_pengiriman');
        });
    }
};
