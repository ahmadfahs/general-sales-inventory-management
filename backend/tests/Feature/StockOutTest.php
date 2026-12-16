<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class StockOutTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_can_remove_stock_and_record_reason_and_balances(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create(['quantity' => 10]);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/stock-out', $this->payload($product, 3, 'Damaged'));

        $response->assertCreated()->assertJsonPath('quantity_before', 10)->assertJsonPath('quantity_removed', 3)->assertJsonPath('quantity_after', 7);
        $this->assertSame(7, $product->fresh()->quantity);
        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id, 'user_id' => $user->id, 'type' => 'stock_out',
            'quantity' => 3, 'before_quantity' => 10, 'after_quantity' => 7, 'reason' => 'Damaged',
        ]);
    }

    public function test_removing_all_available_stock_is_allowed(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);

        $this->actingAs(User::factory()->create(), 'sanctum')
            ->postJson('/api/stock-out', $this->payload($product, 10))->assertCreated()->assertJsonPath('quantity_after', 0);

        $this->assertSame(0, $product->fresh()->quantity);
    }

    public function test_excessive_or_invalid_quantities_leave_stock_and_history_unchanged(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $this->actingAs(User::factory()->create(), 'sanctum');

        foreach ([0, -1, 1.5, 11] as $quantity) {
            $this->postJson('/api/stock-out', $this->payload($product, $quantity))->assertUnprocessable();
        }

        $this->assertSame(10, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_inactive_product_is_rejected_without_changes(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $product->delete();

        $this->actingAs(User::factory()->create(), 'sanctum')
            ->postJson('/api/stock-out', $this->payload($product, 2))->assertUnprocessable()->assertJsonValidationErrors('product_id');

        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_repeating_a_submission_replays_without_removing_stock_twice(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product, 3, 'Lost');
        $this->actingAs(User::factory()->create(), 'sanctum');

        $first = $this->postJson('/api/stock-out', $payload)->assertCreated();
        $second = $this->postJson('/api/stock-out', $payload)->assertCreated();

        $this->assertEqualsCanonicalizing($first->json(), $second->json());
        $this->assertSame(7, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_submission_id_cannot_be_reused_for_a_different_request(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product, 3);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-out', $payload)->assertCreated();

        $this->postJson('/api/stock-out', [...$payload, 'quantity' => 4])->assertConflict();
        $this->assertSame(7, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_failure_while_saving_response_rolls_back_stock_and_movement(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = $this->payload($product, 3);
        $this->actingAs(User::factory()->create(), 'sanctum');
        StockMovement::updating(function () { throw new \RuntimeException('Simulated response write failure'); });
        try {
            $this->postJson('/api/stock-out', $payload)->assertStatus(500);
        } finally {
            StockMovement::flushEventListeners();
        }

        $this->assertSame(10, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    private function payload(Product $product, mixed $quantity, ?string $reason = null): array
    {
        return ['submission_id' => (string) Str::uuid(), 'product_id' => $product->id, 'quantity' => $quantity, 'reason' => $reason];
    }
}
