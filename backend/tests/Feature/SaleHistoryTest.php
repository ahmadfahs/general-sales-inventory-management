<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleHistoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_view_sales_history(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
        ]);

        $sale = Sale::factory()->create([
            'user_id' => $user->id,
            'total_amount' => 20,
            'payment_method' => 'CASH',
            'status' => 'COMPLETED',
        ]);

        SaleItem::factory()->create([
            'sale_id' => $sale->id,
            'product_id' => $product->id,
            'quantity' => 2,
            'unit_price' => 10,
            'subtotal' => 20,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales');

        $response->assertOk()
            ->assertJsonPath('data.0.id', $sale->id)
            ->assertJsonPath('data.0.total_amount', '20.00')
            ->assertJsonPath('data.0.payment_method', 'CASH');
    }

    public function test_authenticated_user_can_view_sale_details(): void
{
    $user = User::factory()->create();
    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'name' => 'Laptop',
        'selling_price' => 15,
    ]);

    $sale = Sale::factory()->create([
        'user_id' => $user->id,
        'total_amount' => 30,
        'payment_method' => 'CASH',
        'status' => 'COMPLETED',
    ]);

    SaleItem::factory()->create([
        'sale_id' => $sale->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price' => 15,
        'subtotal' => 30,
    ]);

    $response = $this->actingAs($user, 'sanctum')
        ->getJson('/api/sales/' . $sale->id);

    $response->assertOk()
        ->assertJsonPath('data.id', $sale->id)
        ->assertJsonPath('data.total_amount', '30.00')
        ->assertJsonPath('data.items.0.product_name', 'Laptop')
        ->assertJsonPath('data.items.0.quantity', 2)
        ->assertJsonPath('data.items.0.unit_price', '15.00')
        ->assertJsonPath('data.items.0.subtotal', '30.00');
}

    public function test_sales_history_only_shows_completed_sales(): void
{
    $user = User::factory()->create();

    Sale::factory()->create([
        'user_id' => $user->id,
        'status' => 'COMPLETED',
    ]);

    Sale::factory()->create([
        'user_id' => $user->id,
        'status' => 'PENDING',
    ]);

    $response = $this->actingAs($user, 'sanctum')
        ->getJson('/api/sales');

    $response->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.status', 'COMPLETED');
}

    public function test_sale_details_remain_available_after_product_is_soft_deleted(): void
{
    $user = User::factory()->create();
    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'name' => 'Laptop',
        'selling_price' => 15,
    ]);

    $sale = Sale::factory()->create([
        'user_id' => $user->id,
        'total_amount' => 30,
        'status' => 'COMPLETED',
    ]);

    SaleItem::factory()->create([
        'sale_id' => $sale->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price' => 15,
        'subtotal' => 30,
    ]);

    $product->delete();

    $response = $this->actingAs($user, 'sanctum')
        ->getJson('/api/sales/' . $sale->id);

    $response->assertOk()
        ->assertJsonPath('data.items.0.product_name', 'Laptop')
        ->assertJsonPath('data.items.0.unit_price', '15.00');
}

    public function test_sales_history_supports_pagination(): void
{
    $user = User::factory()->create();

    Sale::factory()->count(3)->create([
        'user_id' => $user->id,
        'status' => 'COMPLETED',
    ]);

    $response = $this->actingAs($user, 'sanctum')
        ->getJson('/api/sales?per_page=2&page=1');

    $response->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.total', 3);
}

    public function test_unauthenticated_user_cannot_access_sales_history(): void
{
    $sale = Sale::factory()->create();

    $this->getJson('/api/sales')
        ->assertUnauthorized();

    $this->getJson('/api/sales/' . $sale->id)
        ->assertUnauthorized();
}

}