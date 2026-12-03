<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StockInQuantityValidationTest extends TestCase
{
    use RefreshDatabase;

    public static function invalidQuantities(): array
    {
        return [
            'boolean true' => ['true'],
            'boolean false' => ['false'],
            'numeric string' => ['"5"'],
            'decimal string' => ['"1.5"'],
            'fraction' => ['1.5'],
            'whole-valued float' => ['5.0'],
            'exponent' => ['1e2'],
            'null' => ['null'],
            'array' => ['[]'],
            'object' => ['{}'],
            'zero' => ['0'],
            'negative' => ['-1'],
        ];
    }

    #[DataProvider('invalidQuantities')]
    public function test_invalid_quantity_leaves_stock_and_history_unchanged(string $quantityJson): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $this->actingAs(User::factory()->create(), 'sanctum');

        // Raw JSON preserves 5.0 and 1e2 as floats instead of encoding them as integers.
        $body = sprintf('{"receipt_id":"%s","product_id":%d,"quantity":%s}',
            Str::uuid(), $product->id, $quantityJson);
        $this->call('POST', '/api/stock-in', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $body)->assertUnprocessable()->assertJsonValidationErrors('quantity');

        $this->assertSame(10, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public static function positiveIntegers(): array
    {
        return [[1], [5], [1000]];
    }

    #[DataProvider('positiveIntegers')]
    public function test_positive_json_integers_are_accepted(int $quantity): void
    {
        $product = Product::factory()->create(['quantity' => 0]);
        $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => $product->id,
            'quantity' => $quantity,
        ])->assertCreated()->assertJsonPath('quantity_received', $quantity);

        $this->assertSame($quantity, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_rejected_boolean_does_not_consume_the_receipt_id(): void
    {
        $product = Product::factory()->create(['quantity' => 10]);
        $payload = ['receipt_id' => (string) Str::uuid(), 'product_id' => $product->id];
        $this->actingAs(User::factory()->create(), 'sanctum');

        $this->postJson('/api/stock-in', [...$payload, 'quantity' => true])
            ->assertUnprocessable()->assertJsonPath('errors.quantity.0', 'Quantity must be a whole number.');
        $this->postJson('/api/stock-in', [...$payload, 'quantity' => 5])->assertCreated();

        $this->assertSame(15, $product->fresh()->quantity);
        $this->assertDatabaseCount('stock_movements', 1);
    }
}
