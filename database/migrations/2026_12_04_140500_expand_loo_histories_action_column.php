<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::connection()->getDriverName() === 'mysql') {
            Schema::table('loo_histories', function (Blueprint $table) {
                $table->string('action', 64)->default('created')->change();
            });
        }
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() === 'mysql') {
            DB::table('loo_histories')
                ->whereIn('action', ['fitout_signed_off', 'fitout_signoff_revoked'])
                ->update(['action' => 'fitout_checklist_updated']);

            Schema::table('loo_histories', function (Blueprint $table) {
                $table->enum('action', [
                    'created',
                    'cover_uploaded',
                    'isi_uploaded',
                    'section_filled',
                    'status_changed',
                    'termin_created',
                    'termin_paid',
                    'measurement_recorded',
                    'ba_created',
                    'fitout_started',
                    'fitout_checklist_updated',
                    'fitout_completed',
                    'pre_handover_submitted',
                    'price_adjusted',
                    'handover_completed',
                    'cancelled',
                ])->default('created')->change();
            });
        }
    }
};
