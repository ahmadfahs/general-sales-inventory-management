<?php

use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // The stock_movements table already uses before_quantity and after_quantity.
    }

    public function down(): void
    {
        // No changes to reverse.
    }
};