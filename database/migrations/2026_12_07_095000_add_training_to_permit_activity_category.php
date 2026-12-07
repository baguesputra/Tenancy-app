<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::getConnection()->getDriverName() === 'mysql') {
            $this->rebuildActivityCategoryColumn(withTraining: true);
        }
    }

    public function down(): void
    {
        if (Schema::getConnection()->getDriverName() === 'mysql') {
            $this->rebuildActivityCategoryColumn(withTraining: false);
        }
    }

    private function rebuildActivityCategoryColumn(bool $withTraining): void
    {
        if (Schema::hasColumn('permit_requests', 'activity_category')) {
            Schema::table('permit_requests', function (Blueprint $table) {
                $table->dropIndex('permit_requests_activity_category_idx');
                $table->dropColumn('activity_category');
            });
        }

        $trainingClause = $withTraining ? "\n                    or json_contains(activity_types, '\"training\"')" : '';
        $expr = <<<SQL
            (case
                when json_contains(activity_types, '"pameran"') then 'pameran'
                when json_contains(activity_types, '"langganan_parkir"') then 'parkir'
                when json_contains(activity_types, '"customer_form"') then 'customer'
                when json_contains(activity_types, '"event"')
                    or json_contains(activity_types, '"meeting_internal"')
                    or json_contains(activity_types, '"stock_opname"'){$trainingClause} then 'kegiatan'
                when tenant_id is not null then 'tenant'
                else 'vendor'
            end)
            SQL;

        Schema::table('permit_requests', function (Blueprint $table) use ($expr) {
            $table->string('activity_category', 20)
                ->storedAs($expr)
                ->nullable()
                ->index('permit_requests_activity_category_idx');
        });
    }
};
