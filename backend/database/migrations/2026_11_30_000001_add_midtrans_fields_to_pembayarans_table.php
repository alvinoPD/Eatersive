<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('pembayarans', function (Blueprint $table) {
            // Satu transaksi Midtrans melunasi satu kode grup, sehingga beberapa
            // baris pembayaran boleh memakai midtrans_order_id yang sama.
            $table->string('midtrans_order_id')->nullable()->index()->after('transaction_id');
            $table->string('snap_token')->nullable()->after('midtrans_order_id');
            $table->text('snap_url')->nullable()->after('snap_token');
            $table->string('payment_type')->nullable()->after('snap_url');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pembayarans', function (Blueprint $table) {
            $table->dropColumn(['midtrans_order_id', 'snap_token', 'snap_url', 'payment_type']);
        });
    }
};
