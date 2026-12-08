<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('psm_contracts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('loo_id')->nullable()->unique()->constrained('loos')->nullOnDelete();
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('psm_number', 120)->nullable()->unique();
            $table->string('title', 255)->nullable();
            $table->string('status', 32)->default('draft');

            $table->date('drafted_at')->nullable();
            $table->date('sent_to_tenant_at')->nullable();
            $table->date('signed_date')->nullable();
            $table->date('effective_start_date')->nullable();
            $table->date('effective_end_date')->nullable();

            $table->string('signing_city', 100)->nullable();
            $table->string('first_party_company', 255)->nullable();
            $table->string('first_party_name', 255)->nullable();
            $table->string('first_party_position', 255)->nullable();
            $table->string('first_party_address', 500)->nullable();
            $table->string('second_party_entity', 255)->nullable();
            $table->string('second_party_name', 255)->nullable();
            $table->string('second_party_position', 255)->nullable();
            $table->string('second_party_address', 500)->nullable();

            $table->string('archive_location', 255)->nullable();
            $table->text('special_clauses')->nullable();
            $table->text('notes')->nullable();

            $table->string('draft_file_path', 255)->nullable();
            $table->string('draft_original_name', 255)->nullable();
            $table->string('draft_mime', 100)->nullable();
            $table->timestamp('draft_uploaded_at')->nullable();
            $table->foreignId('draft_uploaded_by')->nullable()->constrained('users')->nullOnDelete();

            $table->string('signed_file_path', 255)->nullable();
            $table->string('signed_original_name', 255)->nullable();
            $table->string('signed_mime', 100)->nullable();
            $table->timestamp('signed_uploaded_at')->nullable();
            $table->foreignId('signed_uploaded_by')->nullable()->constrained('users')->nullOnDelete();

            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('signed_recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['branch_id', 'status']);
            $table->index(['branch_id', 'effective_end_date']);
            $table->index('tenant_id');
        });

        Schema::create('psm_addendums', function (Blueprint $table) {
            $table->id();
            $table->foreignId('psm_contract_id')->constrained('psm_contracts')->cascadeOnDelete();
            $table->unsignedSmallInteger('sequence_no');
            $table->string('addendum_number', 120)->nullable();
            $table->string('change_type', 50)->default('perubahan_pasal_lainnya');
            $table->string('title', 255);
            $table->text('summary');
            $table->text('clause_details')->nullable();
            $table->string('status', 32)->default('draft');
            $table->date('effective_date')->nullable();
            $table->date('signed_date')->nullable();
            $table->string('archive_location', 255)->nullable();
            $table->text('notes')->nullable();

            $table->string('draft_file_path', 255)->nullable();
            $table->string('draft_original_name', 255)->nullable();
            $table->string('draft_mime', 100)->nullable();
            $table->timestamp('draft_uploaded_at')->nullable();
            $table->foreignId('draft_uploaded_by')->nullable()->constrained('users')->nullOnDelete();

            $table->string('signed_file_path', 255)->nullable();
            $table->string('signed_original_name', 255)->nullable();
            $table->string('signed_mime', 100)->nullable();
            $table->timestamp('signed_uploaded_at')->nullable();
            $table->foreignId('signed_uploaded_by')->nullable()->constrained('users')->nullOnDelete();

            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('signed_recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['psm_contract_id', 'sequence_no']);
            $table->index(['psm_contract_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('psm_addendums');
        Schema::dropIfExists('psm_contracts');
    }
};
