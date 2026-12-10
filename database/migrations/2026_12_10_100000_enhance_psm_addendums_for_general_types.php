<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('psm_addendums', function (Blueprint $table) {
            if (! Schema::hasColumn('psm_addendums', 'change_payload')) {
                $table->json('change_payload')->nullable()->after('clause_details');
            }
            if (! Schema::hasColumn('psm_addendums', 'before_snapshot')) {
                $table->json('before_snapshot')->nullable()->after('profile_changes');
            }
            if (! Schema::hasColumn('psm_addendums', 'applied_at')) {
                $table->timestamp('applied_at')->nullable()->after('profile_applied_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('psm_addendums', function (Blueprint $table) {
            $cols = array_values(array_filter([
                'change_payload',
                'before_snapshot',
                'applied_at',
            ], fn (string $col) => Schema::hasColumn('psm_addendums', $col)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};
