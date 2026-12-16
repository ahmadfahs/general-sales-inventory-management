<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SalesHistoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_users_can_list_all_completed_sales_with_pagination(): void
    {
        $viewer = User::factory()->create();
        $cashier = User::factory()->create();
        $product = Product::factory()->create();

        $sales = [];
        for ($index = 0; $index < 26; $index++) {
            $status = $index === 25 ? 'completed' : 'COMPLETED';
            $sales[] = $this->createSale($cashier, $product, $index, $index, $status, "Historical product {$index}");
        }
        $this->createSale($cashier, $product, 99, 99, 'VOIDED');

        $response = $this->actingAs($viewer, 'sanctum')
            ->getJson('/api/sales?page=2');

        $response->assertOk()
            ->assertJsonPath('message', 'Sales retrieved successfully.')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 25)
            ->assertJsonPath('meta.total', 26)
            ->assertJsonPath('data.0.id', $sales[25]->id)
            ->assertJsonPath('data.0.status', 'COMPLETED')
            ->assertJsonPath('data.0.items.0.product_name', 'Historical product 25');

        $this->assertCount(1, $response->json('data'));
    }

    public function test_authenticated_users_can_read_sale_details_after_product_rename_and_soft_delete(): void
    {
        $viewer = User::factory()->create();
        $cashier = User::factory()->create();
        $product = Product::factory()->create([
            'name' => 'Original product name',
            'selling_price' => '12.50',
        ]);
        $sale = $this->createSale($cashier, $product, 1, 0, 'COMPLETED', 'Original product name');

        $product->update(['name' => 'Renamed product']);
        $product->delete();

        $this->actingAs($viewer, 'sanctum')
            ->getJson("/api/sales/{$sale->id}")
            ->assertOk()
            ->assertJsonPath('message', 'Sale retrieved successfully.')
            ->assertJsonPath('data.id', $sale->id)
            ->assertJsonPath('data.sale_number', $sale->sale_number)
            ->assertJsonPath('data.transaction_date', $sale->created_at->toISOString())
            ->assertJsonPath('data.total_amount', '25.00')
            ->assertJsonPath('data.payment_method', 'CARD')
            ->assertJsonPath('data.status', 'COMPLETED')
            ->assertJsonPath('data.items.0.product_name', 'Original product name')
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.unit_price', '12.50')
            ->assertJsonPath('data.items.0.subtotal', '25.00');
    }

    public function test_guest_cannot_read_sales_history_or_sale_details(): void
    {
        $this->getJson('/api/sales')->assertUnauthorized();
        $this->getJson('/api/sales/1')->assertUnauthorized();
    }

    public function test_missing_sale_details_return_not_found(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create();
        $voidedSale = $this->createSale($user, $product, 77, 0, 'VOIDED');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/999999')
            ->assertNotFound();

        $this->getJson("/api/sales/{$voidedSale->id}")->assertNotFound();
    }

    public function test_name_snapshot_migration_backfills_only_names_supported_by_existing_timestamps(): void
    {
        $user = User::factory()->create();
        $unchangedProduct = Product::factory()->create(['name' => 'Unchanged name']);
        $renamedProduct = Product::factory()->create(['name' => 'Current renamed name']);
        $ambiguousProduct = Product::factory()->create(['name' => 'Ambiguous name']);
        DB::table('products')->where('id', $unchangedProduct->id)
            ->update(['updated_at' => now()->subHours(2)]);

        $unchangedSale = $this->createSale($user, $unchangedProduct, 1, 60, 'COMPLETED', 'Unchanged name');
        $renamedSale = $this->createSale($user, $renamedProduct, 2, 60, 'COMPLETED', 'Current renamed name');
        $ambiguousSale = $this->createSale($user, $ambiguousProduct, 3, 60, 'COMPLETED', 'Ambiguous name');
        DB::table('products')->where('id', $ambiguousProduct->id)
            ->update(['updated_at' => $ambiguousSale->created_at]);
        $unchangedItemId = $unchangedSale->saleItems()->value('id');
        $renamedItemId = $renamedSale->saleItems()->value('id');
        $ambiguousItemId = $ambiguousSale->saleItems()->value('id');

        $migration = require database_path('migrations/2026_12_16_000000_add_product_name_snapshot_to_sale_items_table.php');
        $migration->down();
        $migration->up();

        $this->assertSame(
            'Unchanged name',
            DB::table('sale_items')->where('id', $unchangedItemId)->value('product_name'),
        );
        $this->assertNull(DB::table('sale_items')->where('id', $renamedItemId)->value('product_name'));
        $this->assertNull(DB::table('sale_items')->where('id', $ambiguousItemId)->value('product_name'));
    }

    private function createSale(
        User $user,
        Product $product,
        int $number,
        int $minutesAgo = 0,
        string $status = 'COMPLETED',
        string $productName = 'Historical product',
    ): Sale {
        $sale = Sale::create([
            'user_id' => $user->id,
            'sale_number' => sprintf('SALE-HISTORY-%03d', $number),
            'total_amount' => '25.00',
            'payment_method' => 'CARD',
            'status' => $status,
        ]);
        $sale->created_at = now()->subMinutes($minutesAgo);
        $sale->save();

        SaleItem::create([
            'sale_id' => $sale->id,
            'product_id' => $product->id,
            'product_name' => $productName,
            'quantity' => 2,
            'unit_price' => '12.50',
            'subtotal' => '25.00',
        ]);

        return $sale->fresh();
    }
}
