<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleItemTest extends TestCase
{
    use RefreshDatabase;

    public function test_changing_product_price_does_not_change_original_sale_item_price(): void
    {
        // Create a user
        $user = User::factory()->create();

        // Create a product with selling price 10
        $product = Product::factory()->create([
            'selling_price' => 10,
        ]);

        // Create a sale
        $sale = Sale::create([
            'user_id' => $user->id,
            'sale_number' => 'SALE-001',
            'total_amount' => 20,
            'payment_method' => 'cash',
            'status' => 'completed',
        ]);

        // Save the original product price
        $saleItem = SaleItem::create([
            'sale_id' => $sale->id,
            'product_id' => $product->id,
            'quantity' => 2,
            'unit_price' => 10,
            'subtotal' => 20,
        ]);

        // Change the current product price
        $product->update([
            'selling_price' => 15,
        ]);

        // Reload the sale item
        $saleItem->refresh();

        // Original price must remain 10
        $this->assertSame('10.00', $saleItem->fresh()->unit_price);

        // Current product price must be 15
        $this->assertSame('15.00', $product->fresh()->selling_price);
    }
}
