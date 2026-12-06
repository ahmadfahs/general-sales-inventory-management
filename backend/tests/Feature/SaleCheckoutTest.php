<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Idempotency-Key', (string) \Illuminate\Support\Str::uuid());
    }

    public function test_authenticated_user_can_complete_a_sale(): void
    {
        $user = User::factory()->create();

        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 2,
                    ],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Sale completed successfully.')
            ->assertJsonPath('data.payment_method', 'CASH')
            ->assertJsonPath('data.total_amount', '20.00')
            ->assertJsonPath('data.items.0.product_id', $product->id)
            ->assertJsonPath('data.items.0.product_name', $product->name)
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.unit_price', '10.00')
            ->assertJsonPath('data.items.0.subtotal', '20.00');

        $this->assertDatabaseHas('sales', [
            'user_id' => $user->id,
            'total_amount' => 20,
            'payment_method' => 'CASH',
            'status' => 'COMPLETED',
        ]);

        $this->assertDatabaseHas('sale_items', [
            'product_id' => $product->id,
            'quantity' => 2,
            'unit_price' => 10,
            'subtotal' => 20,
        ]);

        $this->assertDatabaseHas('stock_movements', [
        'product_id' => $product->id,
        'user_id' => $user->id,
        'type' => 'SALE',
        'quantity' => 2,
        'before_quantity' => 10,
        'after_quantity' => 8,
        'reason' => 'Stock deducted after sale',
        'reference_type' => 'sale',
        ]);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 8,
        ]);
    }



    public function test_checkout_rejects_quantity_greater_than_available_stock(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 3,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 5,
                    ],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 3,
        ]);

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('sale_items', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }



    public function test_checkout_rejects_zero_and_negative_quantities(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        foreach ([0, -2] as $quantity) {
            $response = $this->actingAs($user, 'sanctum')
                ->postJson('/api/sales', [
                    'items' => [
                        [
                            'product_id' => $product->id,
                            'quantity' => $quantity,
                        ],
                    ],
                    'payment_method' => 'CASH',
                ]);

            $response->assertUnprocessable();
        }

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 10,
        ]);

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('sale_items', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    

    public function test_unauthenticated_user_cannot_complete_a_sale(): void
    {
        $response = $this->postJson('/api/sales', [
            'items' => [
                [
                    'product_id' => 1,
                    'quantity' => 1,
                ],
            ],
            'payment_method' => 'CASH',
        ]);

        $response->assertUnauthorized();

        $this->assertDatabaseCount('sales', 0);
    }

   

    public function test_checkout_rejects_invalid_payment_method(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 1,
                    ],
                ],
                'payment_method' => 'BITCOIN',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 10,
        ]);
    }

    

    public function test_checkout_rejects_duplicate_product_ids(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1],
                    ['product_id' => $product->id, 'quantity' => 2],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 10,
        ]);
    }


    public function test_checkout_rejects_nonexistent_product(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    ['product_id' => 999999, 'quantity' => 1],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
    }

    public function test_checkout_rejects_empty_items_array(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [],
                'payment_method' => 'CASH',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
    }


    public function test_sale_item_keeps_original_price_after_product_price_changes(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 2],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertCreated();

        $saleItem = \App\Models\SaleItem::firstOrFail();

        $product->update(['selling_price' => 15]);

        $this->assertEquals('10.00', $saleItem->fresh()->unit_price);
        $this->assertEquals('15.00', $product->fresh()->selling_price);
    }

    public function test_same_idempotency_key_does_not_create_duplicate_sale(): void
{
    $user = User::factory()->create();

    $product = Product::factory()->create([
        'quantity' => 10,
        'selling_price' => 50,
    ]);

    $key = (string) \Illuminate\Support\Str::uuid();

    $payload = [
        'items' => [
            [
                'product_id' => $product->id,
                'quantity' => 2,
            ],
        ],
        'payment_method' => 'CASH',
    ];

    $firstResponse = $this->actingAs($user)
        ->withHeader('Idempotency-Key', $key)
        ->postJson('/api/sales', $payload)
        ->assertCreated();

    $this->actingAs($user)
        ->withHeader('Idempotency-Key', $key)
        ->postJson('/api/sales', $payload)
        ->assertOk()
        ->assertJsonPath('data.sale_number', $firstResponse->json('data.sale_number'));

    $this->assertDatabaseCount('sales', 1);
    $this->assertDatabaseCount('sale_items', 1);
    $this->assertDatabaseCount('stock_movements', 1);

    $this->assertDatabaseHas('products', [
        'id' => $product->id,
        'quantity' => 8,
    ]);
}

public function test_reusing_an_idempotency_key_with_a_different_payload_returns_conflict(): void
{
    $user = User::factory()->create();
    $product = Product::factory()->create(['quantity' => 10, 'selling_price' => 50]);
    $key = (string) \Illuminate\Support\Str::uuid();

    $this->actingAs($user, 'sanctum')
        ->withHeader('Idempotency-Key', $key)
        ->postJson('/api/sales', [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'payment_method' => 'CASH',
        ])
        ->assertCreated();

    $this->actingAs($user, 'sanctum')
        ->withHeader('Idempotency-Key', $key)
        ->postJson('/api/sales', [
            'items' => [['product_id' => $product->id, 'quantity' => 3]],
            'payment_method' => 'CASH',
        ])
        ->assertStatus(409);

    $this->assertDatabaseCount('sales', 1);
    $this->assertDatabaseHas('products', ['id' => $product->id, 'quantity' => 8]);
}


    public function test_checkout_rolls_back_all_changes_when_stock_movement_creation_fails(): void
{
    $user = User::factory()->create();
    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'selling_price' => 10,
        'quantity' => 10,
    ]);

    // Force stock movement creation to fail.
    \App\Models\StockMovement::creating(function () {
        throw new \RuntimeException('Simulated stock movement failure.');
    });

    try {
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 2,
                    ],
                ],
                'payment_method' => 'CASH',
            ]);
    } catch (\RuntimeException $exception) {
        $this->assertEquals(
            'Simulated stock movement failure.',
            $exception->getMessage()
        );
    }

    $this->assertDatabaseCount('sales', 0);
    $this->assertDatabaseCount('sale_items', 0);
    $this->assertDatabaseCount('stock_movements', 0);

    $this->assertDatabaseHas('products', [
        'id' => $product->id,
        'quantity' => 10,
    ]);
}


public function test_checkout_rejects_a_product_that_was_soft_deleted_after_being_added_to_cart(): void
{
    $user = User::factory()->create();

    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'selling_price' => 10,
        'quantity' => 10,
    ]);

    // Simulate the product being deleted after it was added to the cart.
    $product->delete();

    $response = $this->actingAs($user, 'sanctum')
        ->postJson('/api/sales', [
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 2,
                ],
            ],
            'payment_method' => 'CASH',
        ]);

    $response->assertStatus(422);

    $this->assertDatabaseCount('sales', 0);
    $this->assertDatabaseCount('sale_items', 0);
    $this->assertDatabaseCount('stock_movements', 0);

    $this->assertDatabaseHas('products', [
        'id' => $product->id,
        'quantity' => 10,
    ]);

    $this->assertSoftDeleted('products', [
        'id' => $product->id,
    ]);
}
public function test_same_idempotency_key_with_different_cart_returns_conflict(): void
{
    $user = User::factory()->create();

    $product1 = Product::factory()->create([
        'quantity' => 10,
        'selling_price' => 50,
    ]);

    $product2 = Product::factory()->create([
        'quantity' => 10,
        'selling_price' => 30,
    ]);

    $key = (string) \Illuminate\Support\Str::uuid();

    $this->actingAs($user, 'sanctum')
        ->postJson('/api/sales', [
            'idempotency_key' => $key,
            'items' => [
                ['product_id' => $product1->id, 'quantity' => 2],
            ],
            'payment_method' => 'CASH',
        ])
        ->assertCreated();

    $this->actingAs($user, 'sanctum')
        ->postJson('/api/sales', [
            'idempotency_key' => $key,
            'items' => [
                ['product_id' => $product2->id, 'quantity' => 1],
            ],
            'payment_method' => 'CARD',
        ])
        ->assertStatus(409);

    $this->assertDatabaseCount('sales', 1);
    $this->assertDatabaseCount('sale_items', 1);

    $this->assertDatabaseHas('products', [
        'id' => $product1->id,
        'quantity' => 8,
    ]);

    $this->assertDatabaseHas('products', [
        'id' => $product2->id,
        'quantity' => 10,
    ]);
}


}
