<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Category;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class MySqlConcurrencyTest extends TestCase
{
    use DatabaseTransactions;

    public function test_checkout_cannot_oversell_product(): void
    {
        if (config('database.default') !== 'mysql') {
            $this->markTestSkipped('This test requires MySQL.');
        }

        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 5,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('Idempotency-Key', (string) \Illuminate\Support\Str::uuid())
            ->postJson('/api/sales', [
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 6,
                    ],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 5,
        ]);

        $this->assertDatabaseCount('sales', 0);
    }
}