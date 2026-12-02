<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            // Existing movements and other movement types do not have receipt IDs.
            $table->uuid('receipt_id')->nullable()->unique();
            $table->json('receipt_response')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropUnique(['receipt_id']);
            $table->dropColumn(['receipt_id', 'receipt_response']);
        });
    }
};
