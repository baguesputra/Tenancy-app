<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('loos', function (Blueprint $table) {
            $table->decimal('price_adjustment_initial_area', 10, 2)->nullable()->after('cancel_reason');
            $table->decimal('price_adjustment_confirmed_area', 10, 2)->nullable()->after('price_adjustment_initial_area');
            $table->timestamp('price_adjustment_confirmed_at')->nullable()->after('price_adjustment_confirmed_area');
            $table->foreignId('price_adjustment_confirmed_by')->nullable()->after('price_adjustment_confirmed_at')->constrained('users')->nullOnDelete();
            $table->text('price_adjustment_notes')->nullable()->after('price_adjustment_confirmed_by');
        });

        if (DB::connection()->getDriverName() === 'mysql') {
            Schema::table('loos', function (Blueprint $table) {
                $table->enum('status', [
                    'draft',
                    'pengisian_divisi',
                    'pengukuran_ulang',
                    'penyesuaian_harga',
                    'sebelum_fitout',
                    'setelah_fitout',
                    'completed',
                    'cancelled',
                ])->default('draft')->change();
            });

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

    public function down(): void
    {
        if (DB::connection()->getDriverName() === 'mysql') {
            DB::table('loos')
                ->where('status', 'penyesuaian_harga')
                ->update(['status' => 'pengukuran_ulang']);

            DB::table('loo_histories')
                ->where('action', 'price_adjusted')
                ->update(['action' => 'section_filled']);

            Schema::table('loos', function (Blueprint $table) {
                $table->enum('status', [
                    'draft',
                    'pengisian_divisi',
                    'pengukuran_ulang',
                    'sebelum_fitout',
                    'setelah_fitout',
                    'completed',
                    'cancelled',
                ])->default('draft')->change();
            });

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
                    'handover_completed',
                    'cancelled',
                ])->default('created')->change();
            });
        }

        Schema::table('loos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('price_adjustment_confirmed_by');
            $table->dropColumn([
                'price_adjustment_initial_area',
                'price_adjustment_confirmed_area',
                'price_adjustment_confirmed_at',
                'price_adjustment_notes',
            ]);
        });
    }
};
