<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sale_items', function (Blueprint $table) {
            $table->string('product_name')->nullable()->after('product_id');
        });

        // A product name is a safe historical backfill only when its last
        // update is strictly earlier than the sale. Tied timestamps are
        // ambiguous, so unknown historical names stay null.
        DB::table('sale_items')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->whereNull('sale_items.product_name')
            ->whereColumn('products.updated_at', '<', 'sales.created_at')
            ->select([
                'sale_items.id',
                'products.name as product_name',
            ])
            ->orderBy('sale_items.id')
            ->chunkById(500, function ($saleItems): void {
                foreach ($saleItems as $saleItem) {
                    DB::table('sale_items')
                        ->where('id', $saleItem->id)
                        ->whereNull('product_name')
                        ->update(['product_name' => $saleItem->product_name]);
                }
            }, 'sale_items.id', 'id');
    }

    public function down(): void
    {
        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropColumn('product_name');
        });
    }
};
