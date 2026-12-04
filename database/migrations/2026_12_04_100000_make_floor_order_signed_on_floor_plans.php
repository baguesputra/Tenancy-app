<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Ubah floor_order menjadi signed integer agar lantai basement (B2=-2, B1/B=-1)
        // dan lantai dasar (GF=0) dapat diurutkan secara dinamis per cabang.
        Schema::table('floor_plans', function (Blueprint $table) {
            $table->integer('floor_order')->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('floor_plans', function (Blueprint $table) {
            $table->unsignedInteger('floor_order')->default(1)->change();
        });
    }
};
