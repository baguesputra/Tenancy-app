<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            if (! Schema::hasColumn('tenants', 'akta_pendirian_date')) {
                $table->date('akta_pendirian_date')->nullable()->after('akta_number');
            }
            if (! Schema::hasColumn('tenants', 'sk_akta_perubahan_date')) {
                $table->date('sk_akta_perubahan_date')->nullable()->after('akta_perubahan_date');
            }
            if (! Schema::hasColumn('tenants', 'akta_pendirian_file_path')) {
                $table->string('akta_pendirian_file_path', 255)->nullable()->after('akta_file_path');
            }
            if (! Schema::hasColumn('tenants', 'sk_akta_perubahan_file_path')) {
                $table->string('sk_akta_perubahan_file_path', 255)->nullable()->after('akta_perubahan_file_path');
            }
        });
    }

    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $cols = array_values(array_filter([
                'akta_pendirian_date',
                'sk_akta_perubahan_date',
                'akta_pendirian_file_path',
                'sk_akta_perubahan_file_path',
            ], fn (string $col) => Schema::hasColumn('tenants', $col)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};
