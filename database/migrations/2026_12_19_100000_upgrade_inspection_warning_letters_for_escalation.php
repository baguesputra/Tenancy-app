<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inspection_warning_letters', function (Blueprint $table) {
            $table->uuid('parent_letter_id')->nullable()->after('inspection_id');
            $table->foreign('parent_letter_id')
                ->references('id')
                ->on('inspection_warning_letters')
                ->nullOnDelete();

            $table->string('subject', 255)->nullable()->after('letter_number');
            $table->string('previous_letter_number', 100)->nullable()->after('due_date');
            $table->date('previous_letter_date')->nullable()->after('previous_letter_number');
            $table->string('previous_letter_subject', 255)->nullable()->after('previous_letter_date');

            // Tambahkan composite unique terlebih dahulu sebelum melepas unique lama
            // agar MySQL InnoDB tidak menolak penghapusan index penopang foreign key inspection_id.
            $table->unique(['inspection_id', 'warning_level'], 'warning_letters_inspection_level_unique');
        });

        Schema::table('inspection_warning_letters', function (Blueprint $table) {
            $table->dropUnique('inspection_warning_letters_inspection_id_unique');
        });
    }

    public function down(): void
    {
        Schema::table('inspection_warning_letters', function (Blueprint $table) {
            $table->unique('inspection_id', 'inspection_warning_letters_inspection_id_unique');
        });

        Schema::table('inspection_warning_letters', function (Blueprint $table) {
            $table->dropUnique('warning_letters_inspection_level_unique');
            $table->dropForeign(['parent_letter_id']);
            $table->dropColumn([
                'parent_letter_id',
                'subject',
                'previous_letter_number',
                'previous_letter_date',
                'previous_letter_subject',
            ]);
        });
    }
};
