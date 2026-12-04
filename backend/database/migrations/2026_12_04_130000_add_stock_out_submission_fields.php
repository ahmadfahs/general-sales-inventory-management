<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->uuid('submission_id')->nullable()->unique();
            $table->json('submission_response')->nullable();
            $table->string('reason')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropUnique(['submission_id']);
            $table->dropColumn(['submission_id', 'submission_response', 'reason']);
        });
    }
};
