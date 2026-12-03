<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Illuminate\Support\Str;

class StockInTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_can_receive_stock(): void
    {
        $user = User::factory()->create();

        $category = Category::factory()->create();

        $product = Product::factory()->create([
            'category_id' => $category->id,
            'quantity' => 10,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/stock-in', [
                'receipt_id' => (string) Str::uuid(),
                'product_id' => $product->id,
                'quantity' => 5,
            ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'quantity' => 15,
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'user_id' => $user->id,
            'type' => 'stock_in',
            'quantity' => 5,
            'quantity_before' => 10,
            'quantity_after' => 15,
        ]);
    }
    public function test_invalid_quantity_is_rejected(): void
{
    $user = User::factory()->create();

    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'quantity' => 10,
    ]);

    $response = $this->actingAs($user, 'sanctum')
        ->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => $product->id,
            'quantity' => 0,
        ]);

    $response->assertStatus(422);

    $this->assertDatabaseHas('products', [
        'id' => $product->id,
        'quantity' => 10,
    ]);

    $this->assertDatabaseMissing('stock_movements', [
        'product_id' => $product->id,
    ]);
}


public function test_negative_quantity_is_rejected(): void
{
    $user = User::factory()->create();

    $category = Category::factory()->create();

    $product = Product::factory()->create([
        'category_id' => $category->id,
        'quantity' => 10,
    ]);

    $response = $this->actingAs($user, 'sanctum')
        ->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => $product->id,
            'quantity' => -5,
        ]);

    $response->assertStatus(422);

    $this->assertDatabaseHas('products', [
        'id' => $product->id,
        'quantity' => 10,
    ]);

    $this->assertDatabaseMissing('stock_movements', [
        'product_id' => $product->id,
    ]);
}
    public function test_nonexistent_product_is_rejected(): void
{
    $user = User::factory()->create();

    $response = $this->actingAs($user, 'sanctum')
        ->postJson('/api/stock-in', [
            'receipt_id' => (string) Str::uuid(),
            'product_id' => 99999,
            'quantity' => 5,
        ]);

    $response->assertStatus(422);

    $this->assertDatabaseCount('stock_movements', 0);
}
}
