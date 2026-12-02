<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StockInQuantityLimitTest extends TestCase
{
    use RefreshDatabase;

    public static function overflowingReceipts(): array
    {
        return [
            'already at maximum' => [4294967295, 1],
            'total exceeds maximum' => [4294967294, 2],
            'receipt itself exceeds maximum' => [0, 4294967296],
            'addition could overflow PHP integer' => [10, PHP_INT_MAX],
        ];
    }

    #[DataProvider('overflowingReceipts')]
    public function test_excessive_receipts_are_rejected_without_changing_stock(int $before, int $received): void
    {
        $product = Product::factory()->create(['quantity' => $before]);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => $product->id,
            'quantity' => $received,
        ])->assertUnprocessable()->assertJsonPath('errors.quantity.0',
            'Receiving this quantity would exceed the maximum available stock of 4,294,967,295 units.');

        $this->assertSame($before, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public static function receiptsReachingTheLimit(): array
    {
        return [[4294967294, 1], [0, 4294967295]];
    }

    #[DataProvider('receiptsReachingTheLimit')]
    public function test_receiving_exactly_the_maximum_is_allowed(int $before, int $received): void
    {
        $product = Product::factory()->create(['quantity' => $before]);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => $product->id,
            'quantity' => $received,
        ])->assertCreated()->assertJsonPath('quantity_after', 4294967295);

        $this->assertSame(4294967295, $product->fresh()->quantity);
        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id, 'quantity' => $received,
            'quantity_before' => $before, 'quantity_after' => 4294967295,
        ]);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_receipt_replay_at_the_limit_succeeds_and_rejected_delivery_preserves_history(): void
    {
        $product = Product::factory()->create(['quantity' => 4294967290]);
        $payload = ['receipt_id' => (string) Str::uuid(), 'product_id' => $product->id, 'quantity' => 5];
        $this->actingAs(User::factory()->create(), 'sanctum');
        $first = $this->postJson('/api/stock-in', $payload)->assertCreated();
        $originalMovement = StockMovement::firstOrFail()->toArray();

        $this->postJson('/api/stock-in', [
            ...$payload, 'receipt_id' => (string) Str::uuid(), 'quantity' => 1,
        ])->assertUnprocessable()->assertJsonValidationErrors('quantity');
        $this->assertSame($first->json(), $this->postJson('/api/stock-in', $payload)->assertCreated()->json());

        $this->assertSame(4294967295, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
        $this->assertSame($originalMovement, StockMovement::firstOrFail()->toArray());
    }

    public function test_rejected_receipt_can_be_corrected_using_the_same_id(): void
    {
        $product = Product::factory()->create(['quantity' => 4294967294]);
        $payload = ['receipt_id' => (string) Str::uuid(), 'product_id' => $product->id];
        $this->actingAs(User::factory()->create(), 'sanctum');

        $this->postJson('/api/stock-in', [...$payload, 'quantity' => 2])->assertUnprocessable();
        $this->postJson('/api/stock-in', [...$payload, 'quantity' => 1])->assertCreated();

        $this->assertSame(4294967295, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }
}
