<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StockMovementHistoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_read_inventory_history(): void
    {
        $this->getJson('/api/inventory/movements')->assertUnauthorized();
    }

    public static function accountTypes(): array
    {
        return ['employee' => [false], 'owner' => [true]];
    }

    #[DataProvider('accountTypes')]
    public function test_authenticated_users_can_read_store_history(bool $isOwner): void
    {
        $recorder = User::factory()->create();
        $product = Product::factory()->create();
        $movement = $this->movement($product, $recorder);

        $this->actingAs(User::factory()->create(['is_owner' => $isOwner]), 'sanctum')
            ->getJson('/api/inventory/movements')->assertOk()
            ->assertJsonPath('data.0.id', $movement->id)
            ->assertJsonPath('data.0.product.name', $product->name)
            ->assertJsonPath('data.0.product.sku', $product->sku)
            ->assertJsonPath('data.0.user.name', $recorder->name)
            ->assertJsonPath('data.0.quantity', 5)
            ->assertJsonPath('data.0.quantity_before', 10)
            ->assertJsonPath('data.0.quantity_after', 15)
            ->assertJsonPath('meta.total', 1);
    }

    public function test_received_stock_appears_once_with_its_saved_quantities_and_timestamp(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $user = User::factory()->create();
        $payload = ['receipt_id' => (string) Str::uuid(), 'product_id' => $product->id, 'quantity' => 5];
        $this->actingAs($user, 'sanctum');
        $receipt = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $this->postJson('/api/stock-in', $payload)->assertCreated();

        $response = $this->getJson('/api/inventory/movements')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $receipt->json('movement_id'))
            ->assertJsonPath('data.0.reference', $payload['receipt_id'])
            ->assertJsonPath('data.0.type', 'stock_in')
            ->assertJsonPath('data.0.quantity_before', 10)
            ->assertJsonPath('data.0.quantity_after', 15)
            ->assertJsonPath('data.0.product.deleted', false)
            ->assertJsonPath('data.0.user.id', $user->id);
        $this->assertSame(StockMovement::firstOrFail()->created_at->toIso8601String(), $response->json('data.0.created_at'));
    }

    public function test_deleted_products_remain_visible_in_history(): void
    {
        $product = Product::factory()->create();
        $user = User::factory()->create();
        $movement = $this->movement($product, $user);
        $product->delete();

        $this->actingAs($user, 'sanctum')->getJson('/api/inventory/movements')->assertOk()
            ->assertJsonPath('data.0.id', $movement->id)
            ->assertJsonPath('data.0.product.name', $product->name)
            ->assertJsonPath('data.0.product.sku', $product->sku)
            ->assertJsonPath('data.0.product.deleted', true);
    }

    public function test_product_filter_options_include_products_with_history_even_after_deletion(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create();
        Product::factory()->create();
        $this->movement($product, $user);
        $product->delete();

        $this->actingAs($user, 'sanctum')->getJson('/api/inventory/movement-products')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $product->id)
            ->assertJsonPath('data.0.name', $product->name)
            ->assertJsonPath('data.0.sku', $product->sku);
    }

    public function test_movements_are_sorted_by_date_then_reference_newest_first(): void
    {
        $product = Product::factory()->create();
        $user = User::factory()->create();
        $newer = $this->movement($product, $user, ['created_at' => '2026-12-02 12:00:00']);
        $older = $this->movement($product, $user, ['created_at' => '2026-12-01 12:00:00']);
        $newerTie = $this->movement($product, $user, ['created_at' => '2026-12-02 12:00:00']);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/inventory/movements')->assertOk();
        $this->assertSame([$newerTie->id, $newer->id, $older->id], array_column($response->json('data'), 'id'));
    }

    public function test_pagination_returns_distinct_pages_of_25_movements(): void
    {
        $product = Product::factory()->create();
        $user = User::factory()->create();
        for ($index = 0; $index < 26; $index++) {
            $this->movement($product, $user, ['created_at' => '2026-12-02 12:00:00']);
        }
        $this->actingAs($user, 'sanctum');
        $first = $this->getJson('/api/inventory/movements')->assertOk()->assertJsonCount(25, 'data')
            ->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.total', 26)->assertJsonPath('meta.per_page', 25);
        $second = $this->getJson('/api/inventory/movements?page=2')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.current_page', 2);

        $this->assertSame([], array_intersect(array_column($first->json('data'), 'id'), array_column($second->json('data'), 'id')));
    }

    public function test_empty_history_has_valid_pagination_metadata(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum')->getJson('/api/inventory/movements')
            ->assertOk()->assertJsonPath('data', [])->assertJsonPath('meta.total', 0)
            ->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.last_page', 1);
    }

    public function test_invalid_page_parameters_are_rejected(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum');
        foreach (['0', '-1', '1.5', 'abc', 'page[]=1'] as $value) {
            $query = str_starts_with($value, 'page') ? $value : 'page='.$value;
            $this->getJson('/api/inventory/movements?'.$query)->assertUnprocessable()->assertJsonValidationErrors('page');
        }
    }

    public function test_history_filters_by_product_type_and_inclusive_date_range(): void
    {
        $user = User::factory()->create();
        $selectedProduct = Product::factory()->create();
        $otherProduct = Product::factory()->create();
        $firstDay = $this->movement($selectedProduct, $user, [
            'type' => 'stock_in', 'created_at' => '2026-12-01 00:00:00',
        ]);
        $lastDay = $this->movement($selectedProduct, $user, [
            'type' => 'stock_in', 'created_at' => '2026-12-03 23:59:59',
        ]);
        $this->movement($selectedProduct, $user, [
            'type' => 'stock_out', 'created_at' => '2026-12-02 12:00:00',
        ]);
        $this->movement($otherProduct, $user, [
            'type' => 'stock_in', 'created_at' => '2026-12-02 12:00:00',
        ]);
        $this->movement($selectedProduct, $user, [
            'type' => 'stock_in', 'created_at' => '2026-11-30 23:59:59',
        ]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/inventory/movements?'.http_build_query([
            'product_id' => $selectedProduct->id,
            'type' => 'stock_in',
            'from_date' => '2026-12-01',
            'to_date' => '2026-12-03',
        ]))->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 2);

        $this->assertSame([$lastDay->id, $firstDay->id], array_column($response->json('data'), 'id'));
    }

    public function test_invalid_history_filters_are_rejected(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->getJson('/api/inventory/movements?product_id=0')->assertUnprocessable()->assertJsonValidationErrors('product_id');
        $this->getJson('/api/inventory/movements?from_date=not-a-date')->assertUnprocessable()->assertJsonValidationErrors('from_date');
        $this->getJson('/api/inventory/movements?type=invalid')->assertUnprocessable()->assertJsonValidationErrors('type');
        $this->getJson('/api/inventory/movements?from_date=2026-12-03&to_date=2026-12-02')
            ->assertUnprocessable()->assertJsonValidationErrors('to_date');
    }

    public function test_private_fields_are_not_exposed(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create();
        $receiptId = (string) Str::uuid();
        $reason = 'Damaged during handling';
        $this->movement($product, $user, [
            'type' => 'stock_out',
            'reason' => $reason,
            'receipt_id' => $receiptId,
            'receipt_response' => ['internal' => 'private response'],
        ]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/inventory/movements')->assertOk();
        $this->assertSame(['id', 'reference', 'type', 'quantity', 'quantity_before', 'quantity_after', 'reason', 'created_at', 'product', 'user'],
            array_keys($response->json('data.0')));
        $this->assertSame($receiptId, $response->json('data.0.reference'));
        $this->assertSame($reason, $response->json('data.0.reason'));
        $this->assertArrayNotHasKey('receipt_response', $response->json('data.0'));
        $this->assertSame(['id', 'name'], array_keys($response->json('data.0.user')));
        $this->assertSame(['id', 'name', 'sku', 'deleted'], array_keys($response->json('data.0.product')));
    }

    private function movement(Product $product, User $user, array $attributes = []): StockMovement
    {
        $movement = new StockMovement;
        $movement->forceFill([
            'product_id' => $product->id, 'user_id' => $user->id, 'type' => 'stock_in',
            'quantity' => 5, 'before_quantity' => 10, 'after_quantity' => 15,
            ...$attributes,
        ])->save();

        return $movement;
    }
}
