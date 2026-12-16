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
        $sale = Sale::factory()->create([
            'user_id' => $user->id,
            'total_amount' => 20,
            'payment_method' => 'CASH',
            'status' => 'COMPLETED',
        ]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/sales');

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
            'product_name' => 'Laptop',
            'quantity' => 2,
            'unit_price' => 15,
            'subtotal' => 30,
        ]);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/' . $sale->id)
            ->assertOk()
            ->assertJsonPath('data.id', $sale->id)
            ->assertJsonPath('data.total_amount', '30.00')
            ->assertJsonPath('data.items.0.product_name', 'Laptop')
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.unit_price', '15.00')
            ->assertJsonPath('data.items.0.subtotal', '30.00');
    }

    public function test_authenticated_users_share_store_sales_history(): void
    {
        $creator = User::factory()->create();
        $viewer = User::factory()->create();
        $sale = Sale::factory()->create([
            'user_id' => $creator->id,
            'status' => 'COMPLETED',
        ]);

        $this->actingAs($viewer, 'sanctum')
            ->getJson('/api/sales')
            ->assertOk()
            ->assertJsonPath('data.0.id', $sale->id);

        $this->actingAs($viewer, 'sanctum')
            ->getJson('/api/sales/' . $sale->id)
            ->assertOk()
            ->assertJsonPath('data.id', $sale->id);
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

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales')
            ->assertOk()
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
            'product_name' => 'Laptop',
            'quantity' => 2,
            'unit_price' => 15,
            'subtotal' => 30,
        ]);
        $product->delete();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/' . $sale->id)
            ->assertOk()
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

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales?per_page=2&page=1')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('meta.total', 3);
    }

    public function test_sales_history_is_ordered_newest_first_with_id_as_tiebreaker(): void
    {
        $user = User::factory()->create();
        $older = Sale::factory()->create([
            'user_id' => $user->id,
            'status' => 'COMPLETED',
            'created_at' => '2026-12-08 10:00:00',
        ]);
        $sameTimeLowerId = Sale::factory()->create([
            'user_id' => $user->id,
            'status' => 'COMPLETED',
            'created_at' => '2026-12-09 10:00:00',
        ]);
        $sameTimeHigherId = Sale::factory()->create([
            'user_id' => $user->id,
            'status' => 'COMPLETED',
            'created_at' => '2026-12-09 10:00:00',
        ]);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales')
            ->assertOk()
            ->assertJsonPath('data.0.id', $sameTimeHigherId->id)
            ->assertJsonPath('data.1.id', $sameTimeLowerId->id)
            ->assertJsonPath('data.2.id', $older->id);
    }

    public function test_sales_history_rejects_invalid_pagination_parameters(): void
    {
        $user = User::factory()->create();

        foreach (['page=0', 'page=not-a-number', 'per_page=0', 'per_page=101', 'per_page=abc'] as $query) {
            $this->actingAs($user, 'sanctum')
                ->getJson('/api/sales?' . $query)
                ->assertUnprocessable();
        }
    }

    public function test_missing_or_non_completed_sale_returns_not_found(): void
    {
        $user = User::factory()->create();
        $pendingSale = Sale::factory()->create([
            'user_id' => $user->id,
            'status' => 'PENDING',
        ]);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/999999')
            ->assertNotFound();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/' . $pendingSale->id)
            ->assertNotFound();
    }

    public function test_sale_details_keep_original_amounts_after_product_price_changes(): void
    {
        $user = User::factory()->create();
        $category = Category::factory()->create();
        $product = Product::factory()->create([
            'category_id' => $category->id,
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

        $product->update(['selling_price' => 99]);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/sales/' . $sale->id)
            ->assertOk()
            ->assertJsonPath('data.items.0.unit_price', '15.00')
            ->assertJsonPath('data.items.0.subtotal', '30.00');
    }

    public function test_unauthenticated_user_cannot_access_sales_history(): void
    {
        $sale = Sale::factory()->create();

        $this->getJson('/api/sales')->assertUnauthorized();
        $this->getJson('/api/sales/' . $sale->id)->assertUnauthorized();
    }
}
