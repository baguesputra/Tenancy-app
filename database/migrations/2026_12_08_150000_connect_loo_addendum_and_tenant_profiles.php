<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            if (! Schema::hasColumn('tenants', 'business_category')) {
                $table->string('business_category', 150)->nullable()->after('trade_name');
            }
            if (! Schema::hasColumn('tenants', 'opening_target_date')) {
                $table->date('opening_target_date')->nullable()->after('business_category');
            }
            if (! Schema::hasColumn('tenants', 'operating_hours_start')) {
                $table->string('operating_hours_start', 10)->nullable()->after('opening_target_date');
            }
            if (! Schema::hasColumn('tenants', 'operating_hours_end')) {
                $table->string('operating_hours_end', 10)->nullable()->after('operating_hours_start');
            }
            if (! Schema::hasColumn('tenants', 'akta_perubahan_date')) {
                $table->date('akta_perubahan_date')->nullable()->after('akta_date');
            }
            if (! Schema::hasColumn('tenants', 'legal_notes')) {
                $table->text('legal_notes')->nullable()->after('legal_pic_email');
            }
            if (! Schema::hasColumn('tenants', 'last_legal_addendum_id')) {
                $table->foreignId('last_legal_addendum_id')
                    ->nullable()
                    ->after('loo_id')
                    ->constrained('psm_addendums')
                    ->nullOnDelete();
            }
        });

        Schema::table('psm_addendums', function (Blueprint $table) {
            if (! Schema::hasColumn('psm_addendums', 'profile_changes')) {
                $table->json('profile_changes')->nullable()->after('clause_details');
            }
            if (! Schema::hasColumn('psm_addendums', 'profile_applied_at')) {
                $table->timestamp('profile_applied_at')->nullable()->after('signed_recorded_by');
            }
        });
    }

    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            if (Schema::hasColumn('tenants', 'last_legal_addendum_id')) {
                $table->dropConstrainedForeignId('last_legal_addendum_id');
            }

            $cols = array_values(array_filter([
                'business_category',
                'opening_target_date',
                'operating_hours_start',
                'operating_hours_end',
                'akta_perubahan_date',
                'legal_notes',
            ], fn (string $col) => Schema::hasColumn('tenants', $col)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('psm_addendums', function (Blueprint $table) {
            $cols = array_values(array_filter([
                'profile_changes',
                'profile_applied_at',
            ], fn (string $col) => Schema::hasColumn('psm_addendums', $col)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};
