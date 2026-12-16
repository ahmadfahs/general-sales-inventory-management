<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\SaleItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SaleCheckoutTest extends TestCase
{
    use RefreshDatabase;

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
                'idempotency_key' => (string) Str::uuid(),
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
            ->assertJsonPath('data.total_amount', '20.00');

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
                'idempotency_key' => (string) Str::uuid(),
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 2],
                ],
                'payment_method' => 'CASH',
            ]);

        $response->assertCreated();

        $saleItem = SaleItem::firstOrFail();

        $product->update(['selling_price' => 15]);

        $this->assertEquals('10.00', $saleItem->fresh()->unit_price);
        $this->assertEquals('15.00', $product->fresh()->selling_price);
    }

    public function test_sale_item_keeps_original_product_name_after_rename_and_soft_delete(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create([
            'name' => 'Original lamp name',
            'quantity' => 5,
            'selling_price' => 10,
        ]);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
                'payment_method' => 'CASH',
            ])
            ->assertCreated()
            ->assertJsonPath('data.items.0.product_name', 'Original lamp name');

        $saleItem = SaleItem::firstOrFail();
        $product->update(['name' => 'Renamed lamp']);
        $product->delete();

        $this->assertSame('Original lamp name', $saleItem->fresh()->product_name);
    }

    public function test_same_idempotency_key_does_not_create_duplicate_sale(): void
    {
        $user = User::factory()->create();

        $product = Product::factory()->create([
            'quantity' => 10,
            'selling_price' => 50,
        ]);

        $key = (string) Str::uuid();

        $payload = [
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 2,
                ],
            ],
            'payment_method' => 'CASH',
            'idempotency_key' => $key,
        ];

        $this->actingAs($user)
            ->postJson('/api/sales', $payload)
            ->assertCreated();

        $this->actingAs($user)
            ->postJson('/api/sales', $payload)
            ->assertOk();

        $this->assertDatabaseCount('sales', 1);
        $this->assertDatabaseCount('sale_items', 1);
        $this->assertDatabaseCount('stock_movements', 1);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 8,
        ]);
    }

    public function test_same_user_cannot_reuse_an_idempotency_key_for_a_different_checkout(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create([
            'quantity' => 10,
            'selling_price' => 50,
        ]);
        $key = (string) Str::uuid();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payment_method' => 'CASH',
                'idempotency_key' => $key,
            ])
            ->assertCreated();

        $changedCart = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [['product_id' => $product->id, 'quantity' => 3]],
                'payment_method' => 'CASH',
                'idempotency_key' => $key,
            ]);

        $changedCart->assertStatus(409)
            ->assertJsonPath('message', 'This idempotency key has already been used for a different checkout.');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payment_method' => 'CARD',
                'idempotency_key' => $key,
            ])
            ->assertStatus(409);

        $this->assertDatabaseCount('sales', 1);
        $this->assertDatabaseCount('sale_items', 1);
        $this->assertDatabaseCount('stock_movements', 1);
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 8,
        ]);
    }

    public function test_different_users_can_use_the_same_idempotency_key(): void
    {
        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $product = Product::factory()->create([
            'quantity' => 10,
            'selling_price' => 50,
        ]);
        $key = (string) Str::uuid();
        $payload = [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'payment_method' => 'CASH',
            'idempotency_key' => $key,
        ];

        $firstResponse = $this->actingAs($firstUser, 'sanctum')
            ->postJson('/api/sales', $payload)
            ->assertCreated();
        $secondResponse = $this->actingAs($secondUser, 'sanctum')
            ->postJson('/api/sales', $payload)
            ->assertCreated();

        $this->assertNotSame(
            $firstResponse->json('data.sale_number'),
            $secondResponse->json('data.sale_number'),
        );
        $this->assertDatabaseCount('sales', 2);
        $this->assertDatabaseCount('sale_items', 2);
        $this->assertDatabaseCount('stock_movements', 2);
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 6,
        ]);
    }

    public function test_checkout_accepts_idempotency_header_and_returns_frontend_receipt_shape(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create([
            'quantity' => 10,
            'selling_price' => 12.5,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payment_method' => 'CASH',
            ], [
                'Idempotency-Key' => (string) Str::uuid(),
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'data' => [
                    'sale_number',
                    'total_amount',
                    'payment_method',
                    'status',
                    'items' => [[
                        'product_id',
                        'product_name',
                        'quantity',
                        'unit_price',
                        'subtotal',
                    ]],
                ],
            ])
            ->assertJsonPath('data.items.0.product_id', $product->id)
            ->assertJsonPath('data.items.0.product_name', $product->name);
    }

    public function test_scrum31_forced_checkout_failure_rolls_back_sale_items_stock_and_movements(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 5,
        ]);

        \App\Models\StockMovement::creating(function () {
            throw new \RuntimeException('Simulated stock movement failure.');
        });

        $this->withoutExceptionHandling();

        try {
            $this->actingAs($user, 'sanctum')
                ->withHeader('Idempotency-Key', (string) Str::uuid())
                ->postJson('/api/sales', [
                    'items' => [['product_id' => $product->id, 'quantity' => 2]],
                    'payment_method' => 'CASH',
                ]);
            $this->fail('Expected the stock movement creation to fail.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Simulated stock movement failure.', $exception->getMessage());
        } finally {
            \App\Models\StockMovement::getEventDispatcher()->forget(
                'eloquent.creating: App\\Models\\StockMovement'
            );
        }

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('sale_items', 0);
        $this->assertDatabaseCount('stock_movements', 0);
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 5,
        ]);
    }

    public function test_checkout_rejects_a_product_soft_deleted_after_it_was_added_to_cart(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 10,
        ]);

        $product->delete();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/sales', [
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payment_method' => 'CASH',
            ])
            ->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('sale_items', 0);
        $this->assertDatabaseCount('stock_movements', 0);
        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 10,
        ]);
        $this->assertSoftDeleted('products', ['id' => $product->id]);
    }
}
