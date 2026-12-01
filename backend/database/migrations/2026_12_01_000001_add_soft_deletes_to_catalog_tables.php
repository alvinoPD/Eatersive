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
        if (Schema::hasTable('daftar_layanans') && ! Schema::hasColumn('daftar_layanans', 'deleted_at')) {
            Schema::table('daftar_layanans', function (Blueprint $table) {
                $table->softDeletes();
            });
        }

        if (Schema::hasTable('membership_plans') && ! Schema::hasColumn('membership_plans', 'deleted_at')) {
            Schema::table('membership_plans', function (Blueprint $table) {
                $table->softDeletes();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('daftar_layanans') && Schema::hasColumn('daftar_layanans', 'deleted_at')) {
            Schema::table('daftar_layanans', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }

        if (Schema::hasTable('membership_plans') && Schema::hasColumn('membership_plans', 'deleted_at')) {
            Schema::table('membership_plans', function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }
    }
};
