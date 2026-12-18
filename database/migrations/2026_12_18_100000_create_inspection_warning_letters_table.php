<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inspection_warning_letters', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('inspection_id')->unique();
            $table->foreign('inspection_id')->references('id')->on('inspections')->cascadeOnDelete();

            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();

            $table->string('letter_number', 100);
            $table->unsignedTinyInteger('warning_level')->default(1);
            $table->date('issued_date');
            $table->date('due_date');

            $table->string('city', 100);
            $table->string('mall_name', 150);
            $table->string('tenant_name_snapshot', 200);
            $table->string('tenant_category_label', 150)->nullable();
            $table->string('unit_location_snapshot', 255)->nullable();
            $table->string('office_phone', 120)->nullable();

            $table->string('signer_left_name', 150);
            $table->string('signer_left_position', 150);
            $table->string('signer_right_name', 150);
            $table->string('signer_right_position', 150);

            $table->json('cc_list')->nullable();
            $table->string('letterhead_mode', 20)->default('preprinted');
            $table->json('items');
            $table->boolean('sync_capa_due_date')->default(true);

            $table->timestamps();

            $table->index(['tenant_id', 'issued_date'], 'warning_letters_tenant_issued_idx');
            $table->index(['branch_id', 'letter_number'], 'warning_letters_branch_number_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inspection_warning_letters');
    }
};
