<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogSessionIntegrationTest extends TestCase
{
    use RefreshDatabase;

    /** Exercise the catalog through the same employee login and logout endpoints as the SPA. */
    public function test_employee_session_can_manage_the_catalog_until_logout(): void
    {
        $employee = User::factory()->create(['is_owner' => false, 'is_active' => true]);
        $this->withHeader('Referer', 'http://localhost:3000');

        $this->getJson('/api/categories')->assertUnauthorized();
        $this->getJson('/api/products?search=mouse')->assertUnauthorized();
        $this->postJson('/api/login', [
            'email' => $employee->email,
            'password' => 'password',
        ])->assertOk();
        $this->getJson('/api/user')->assertOk()->assertJsonPath('id', $employee->id);

        $id = $this->postJson('/api/categories', ['name' => 'Input devices'])
            ->assertCreated()->json('data.id');
        $this->putJson("/api/categories/{$id}", ['name' => 'Accessories'])->assertOk();
        $this->getJson('/api/categories')->assertOk()->assertJsonPath('data.0.name', 'Accessories');

        $input = [
            'name' => 'Mouse',
            'category_id' => $id,
            'sku' => 'SCRUM22-MOUSE',
            'barcode' => '000123',
            'cost_price' => '10.50',
            'selling_price' => '20.00',
            'minimum_stock_level' => 2,
        ];
        $productId = $this->postJson('/api/products', $input)
            ->assertCreated()->assertJsonPath('data.quantity', 0)->json('data.id');
        $this->getJson('/api/products?search=000123')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $productId);
        $this->postJson('/api/products', $input)->assertUnprocessable()
            ->assertJsonValidationErrors(['sku', 'barcode']);

        $this->postJson('/api/logout')->assertOk();
        // Reset the cached guard so these requests must resolve the invalidated session again.
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/user')->assertUnauthorized();
        $this->getJson('/api/categories')->assertUnauthorized();
        $this->putJson("/api/categories/{$id}", ['name' => 'Denied'])->assertUnauthorized();
        $this->getJson('/api/products')->assertUnauthorized();
        $this->postJson('/api/products', $input)->assertUnauthorized();
        $this->assertDatabaseHas('categories', ['id' => $id, 'name' => 'Accessories']);
        $this->assertDatabaseCount('products', 1);
    }
}
