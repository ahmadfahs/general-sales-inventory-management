<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class StockInIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_repeating_a_receipt_returns_the_original_response_without_adding_stock(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');

        $first = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $second = $this->postJson('/api/stock-in', $payload)->assertCreated();

        $this->assertEqualsCanonicalizing($first->json(), $second->json());
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
        $this->assertDatabaseHas('stock_movements', ['receipt_id' => $payload['receipt_id']]);
    }

    public function test_a_new_receipt_id_allows_another_delivery_of_the_same_quantity(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $this->actingAs(User::factory()->create(), 'sanctum');

        $first = $this->postJson('/api/stock-in', $this->payload($product))->assertCreated();
        $second = $this->postJson('/api/stock-in', $this->payload($product))->assertCreated();

        $this->assertNotSame($first->json('movement_id'), $second->json('movement_id'));
        $this->assertSame(20, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 2);
    }

    public function test_receipt_replay_preserves_the_original_product_name_and_totals(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $first = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $product->refresh()->update(['name' => 'Renamed product']);
        $this->postJson('/api/stock-in', $this->payload($product))->assertCreated();

        $this->assertEqualsCanonicalizing($first->json(), $this->postJson('/api/stock-in', $payload)->assertCreated()->json());
        $this->assertSame(20, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 2);
    }

    public function test_a_completed_receipt_can_be_replayed_after_product_deletion(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $first = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $product->delete();

        $this->assertEqualsCanonicalizing($first->json(), $this->postJson('/api/stock-in', $payload)->assertCreated()->json());
        $this->postJson('/api/stock-in', $this->payload($product))->assertUnprocessable()->assertJsonValidationErrors('product_id');
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_reusing_a_receipt_id_with_a_different_quantity_is_rejected(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->postJson('/api/stock-in', $payload)->assertCreated();

        $this->postJson('/api/stock-in', [...$payload, 'quantity' => 7])->assertConflict();
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_reusing_a_receipt_id_with_a_different_product_is_rejected(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $otherProduct = Product::factory()->create(['quantity' => 8]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->postJson('/api/stock-in', $payload)->assertCreated();

        $this->postJson('/api/stock-in', [...$payload, 'product_id' => $otherProduct->id])->assertConflict();
        $this->assertSame(8, $otherProduct->fresh()->quantity);
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_another_user_cannot_replay_or_view_the_original_receipt(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', $payload)->assertCreated();

        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', $payload)
            ->assertConflict()->assertJsonMissingPath('movement_id')->assertJsonMissingPath('product');
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_missing_and_invalid_receipt_ids_are_rejected(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $this->postJson('/api/stock-in', ['product_id' => $product->id, 'quantity' => 5])
            ->assertUnprocessable()->assertJsonValidationErrors('receipt_id');
        $this->postJson('/api/stock-in', [...$this->payload($product), 'receipt_id' => 'invalid'])
            ->assertUnprocessable()->assertJsonValidationErrors('receipt_id');
        $this->assertSame(10, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_receipt_id_casing_does_not_create_another_movement(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        $first = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $second = $this->postJson('/api/stock-in', [...$payload, 'receipt_id' => strtoupper($payload['receipt_id'])])->assertCreated();
        $this->assertEqualsCanonicalizing($first->json(), $second->json());
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_database_enforces_unique_receipt_ids(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', $payload)->assertCreated();
        $movement = StockMovement::firstOrFail();

        $this->expectException(UniqueConstraintViolationException::class);
        $movement->replicate()->save();
    }

    public function test_migration_preserves_existing_movements_without_receipt_ids(): void
    {
        $migration = require database_path('migrations/2026_12_02_120000_add_receipt_identity_to_stock_movements_table.php');
        $migration->down();
        $product = Product::factory()->create(['quantity' => 10]);
        $user = User::factory()->create();
        foreach ([0, 5] as $before) {
            StockMovement::create([
                'product_id' => $product->id, 'user_id' => $user->id, 'type' => 'stock_in',
                'quantity' => 5, 'before_quantity' => $before, 'after_quantity' => $before + 5,
            ]);
        }

        $migration->up();

        $this->assertDatabaseCount('stock_movements', 2);
        $this->assertSame(2, StockMovement::whereNull('receipt_id')->count());
        $this->assertDatabaseHas('stock_movements', ['before_quantity' => 0, 'after_quantity' => 5]);
        $this->assertDatabaseHas('stock_movements', ['before_quantity' => 5, 'after_quantity' => 10]);
        $this->actingAs($user, 'sanctum')->postJson('/api/stock-in', $this->payload($product))->assertCreated();
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 3);
    }

    public function test_failure_while_saving_receipt_response_rolls_back_and_allows_retry(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product);
        $this->actingAs(User::factory()->create(), 'sanctum');
        StockMovement::updating(function () { throw new \RuntimeException('Simulated receipt write failure'); });
        try {
            $this->postJson('/api/stock-in', $payload)->assertStatus(500);
        } finally {
            StockMovement::flushEventListeners();
        }
        $this->assertSame(10, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);

        $this->postJson('/api/stock-in', $payload)->assertCreated();
        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    private function payload(Product $product): array
    {
        return ['receipt_id' => (string) Str::uuid(), 'product_id' => $product->id, 'quantity' => 5];
    }
}
