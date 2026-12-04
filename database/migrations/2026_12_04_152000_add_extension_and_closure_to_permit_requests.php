<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('permit_requests', 'parent_permit_id')) {
            Schema::table('permit_requests', function (Blueprint $table) {
                $table->uuid('parent_permit_id')->nullable()->after('id');
                $table->uuid('root_permit_id')->nullable()->after('parent_permit_id');
                $table->unsignedSmallInteger('extension_number')->default(0)->after('root_permit_id');
                $table->text('extension_note')->nullable()->after('notes');
                $table->timestamp('expired_at')->nullable()->after('status');
                $table->foreignId('closed_by')->nullable()->after('expired_at')->constrained('users')->nullOnDelete();
                $table->timestamp('closed_at')->nullable()->after('closed_by');
                $table->text('closed_reason')->nullable()->after('closed_at');

                $table->foreign('parent_permit_id', 'pr_parent_permit_fk')
                    ->references('id')->on('permit_requests')->nullOnDelete();
                $table->foreign('root_permit_id', 'pr_root_permit_fk')
                    ->references('id')->on('permit_requests')->nullOnDelete();

                $table->index('parent_permit_id');
                $table->index('root_permit_id');
            });
        }

        foreach (['permit_ktp_photos', 'permit_goods', 'permit_workers'] as $tableName) {
            if (! Schema::hasColumn($tableName, 'carried_from_permit_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->uuid('carried_from_permit_id')->nullable()->index();
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['permit_ktp_photos', 'permit_goods', 'permit_workers'] as $tableName) {
            if (Schema::hasColumn($tableName, 'carried_from_permit_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropIndex(['carried_from_permit_id']);
                    $table->dropColumn('carried_from_permit_id');
                });
            }
        }

        if (Schema::hasColumn('permit_requests', 'parent_permit_id')) {
            Schema::table('permit_requests', function (Blueprint $table) {
                $table->dropForeign('pr_parent_permit_fk');
                $table->dropForeign('pr_root_permit_fk');
                $table->dropForeign(['closed_by']);

                $table->dropIndex(['parent_permit_id']);
                $table->dropIndex(['root_permit_id']);

                $table->dropColumn([
                    'parent_permit_id',
                    'root_permit_id',
                    'extension_number',
                    'extension_note',
                    'expired_at',
                    'closed_by',
                    'closed_at',
                    'closed_reason',
                ]);
            });
        }
    }
};
