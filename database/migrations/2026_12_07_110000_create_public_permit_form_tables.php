<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('public_form_counters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->unique()->constrained('branches')->cascadeOnDelete();
            $table->string('public_token', 64)->unique();
            $table->string('counter_code', 16);
            $table->date('code_date');
            $table->boolean('is_enabled')->default(true);
            $table->foreignId('rotated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('rotated_at')->nullable();
            $table->timestamps();
        });

        Schema::create('public_form_invites', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('token', 64)->unique();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->string('form_type', 20);
            $table->foreignId('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('label', 120)->nullable();
            $table->unsignedSmallInteger('max_uses')->default(1);
            $table->unsignedSmallInteger('used_count')->default(0);
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'form_type']);
            $table->index('expires_at');
        });

        Schema::table('permit_requests', function (Blueprint $table) {
            $table->string('submission_source', 30)->nullable()->index();
            $table->foreignUuid('public_invite_id')->nullable()->constrained('public_form_invites')->nullOnDelete();
            $table->string('submitted_ip', 45)->nullable();
            $table->string('submitted_user_agent', 255)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('permit_requests', function (Blueprint $table) {
            $table->dropConstrainedForeignId('public_invite_id');
            $table->dropIndex(['submission_source']);
            $table->dropColumn(['submission_source', 'submitted_ip', 'submitted_user_agent']);
        });

        Schema::dropIfExists('public_form_invites');
        Schema::dropIfExists('public_form_counters');
    }
};
