<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->renameColumn('quantity_before', 'before_quantity');
            $table->renameColumn('quantity_after', 'after_quantity');
        });
    }

    public function down(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->renameColumn('before_quantity', 'quantity_before');
            $table->renameColumn('after_quantity', 'quantity_after');
        });
    }
};