<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('roles') || ! Schema::hasTable('permissions')) {
            return;
        }

        $role = Role::where('name', 'tenancy_staff')->where('guard_name', 'web')->first();
        if (! $role) {
            return;
        }

        $existing = Permission::whereIn('name', ['tenancies.view', 'tenancies.edit', 'tenancies.delete'])
            ->where('guard_name', 'web')
            ->pluck('name')
            ->all();

        if ($existing !== []) {
            $role->revokePermissionTo($existing);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        if (! Schema::hasTable('roles') || ! Schema::hasTable('permissions')) {
            return;
        }

        $role = Role::where('name', 'tenancy_staff')->where('guard_name', 'web')->first();
        if (! $role) {
            return;
        }

        $existing = Permission::whereIn('name', ['tenancies.view', 'tenancies.edit'])
            ->where('guard_name', 'web')
            ->pluck('name')
            ->all();

        if ($existing !== []) {
            $role->givePermissionTo($existing);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
