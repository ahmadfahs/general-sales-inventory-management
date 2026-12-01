<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ProductTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_list_or_create_products(): void
    {
        $this->getJson('/api/products')->assertUnauthorized();
        $this->postJson('/api/products', $this->productInput())->assertUnauthorized();
        $this->assertDatabaseCount('products', 0);
    }

    public function test_a_signed_in_user_can_create_and_reload_a_product_with_zero_stock(): void
    {
        $input = $this->productInput([
            'name' => '  Keyboard  ',
            'barcode' => '000123456',
            'quantity' => 25,
            'deleted_at' => '2026-11-25',
        ]);

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/products')->assertOk()->assertJsonPath('data', []);

        $id = $this->postJson('/api/products', $input)->assertCreated()
            ->assertJsonStructure(['message', 'data' => ['id', 'created_at', 'updated_at']])
            ->assertJsonPath('data.name', 'Keyboard')
            ->assertJsonPath('data.category_id', $input['category_id'])
            ->assertJsonPath('data.sku', 'KEY-01')
            ->assertJsonPath('data.barcode', '000123456')
            ->assertJsonPath('data.cost_price', '20.10')
            ->assertJsonPath('data.selling_price', '30.00')
            ->assertJsonPath('data.minimum_stock_level', 5)
            ->assertJsonPath('data.quantity', 0)
            ->assertJsonPath('data.deleted_at', null)
            ->json('data.id');

        $this->assertDatabaseHas('products', ['id' => $id, 'quantity' => 0, 'category_id' => $input['category_id']]);
        $this->actingAs(User::factory()->create())
            ->getJson('/api/products')->assertOk()
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.name', 'Keyboard')
            ->assertJsonPath('data.0.quantity', 0);
    }

    public function test_multiple_products_can_have_no_barcode(): void
    {
        $this->actingAs(User::factory()->create());
        $input = $this->productInput(['cost_price' => '0.00', 'minimum_stock_level' => 0]);

        $this->postJson('/api/products', $input)->assertCreated()
            ->assertJsonPath('data.barcode', null)
            ->assertJsonPath('data.cost_price', '0.00');
        $this->postJson('/api/products', [...$input, 'sku' => 'KEY-02', 'barcode' => '  '])
            ->assertCreated()->assertJsonPath('data.barcode', null);
        $this->postJson('/api/products', [...$input, 'sku' => 'KEY-03', 'barcode' => null])
            ->assertCreated()->assertJsonPath('data.barcode', null);

        $this->assertDatabaseCount('products', 3);
    }

    public function test_duplicate_identifiers_return_field_errors_and_do_not_create_products(): void
    {
        $this->actingAs(User::factory()->create());
        $input = $this->productInput(['barcode' => ' 000123 ']);
        $this->postJson('/api/products', $input)->assertCreated();

        $this->postJson('/api/products', [...$input, 'sku' => ' KEY-01 ', 'barcode' => '000456'])
            ->assertUnprocessable()->assertJsonPath('errors.sku.0', 'This SKU is already in use.');
        $this->postJson('/api/products', [...$input, 'sku' => 'KEY-02', 'barcode' => '000123'])
            ->assertUnprocessable()->assertJsonPath('errors.barcode.0', 'This barcode is already in use.');
        $this->assertDatabaseCount('products', 1);
    }

    public function test_soft_deleted_products_are_hidden_and_keep_their_identifiers(): void
    {
        $this->actingAs(User::factory()->create());
        $input = $this->productInput(['barcode' => '000123']);
        Product::create($input)->delete();

        $this->getJson('/api/products')->assertOk()->assertJsonPath('data', []);
        $this->postJson('/api/products', $input)->assertUnprocessable()->assertJsonValidationErrors(['sku', 'barcode']);
    }

    public function test_required_fields_are_reported_together(): void
    {
        $this->actingAs(User::factory()->create())
            ->postJson('/api/products', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'category_id', 'sku', 'cost_price', 'selling_price', 'minimum_stock_level'])
            ->assertJsonMissingValidationErrors('barcode');
    }

    #[DataProvider('invalidInputs')]
    public function test_invalid_product_fields_are_rejected(string $field, mixed $value): void
    {
        $this->actingAs(User::factory()->create())
            ->postJson('/api/products', $this->productInput([$field => $value]))
            ->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertDatabaseCount('products', 0);
    }

    public static function invalidInputs(): array
    {
        return [
            'blank name' => ['name', '  '],
            'blank SKU' => ['sku', '  '],
            'missing category' => ['category_id', 999999],
            'invalid category id' => ['category_id', 'invalid'],
            'numeric barcode' => ['barcode', 123],
            'negative cost' => ['cost_price', '-0.01'],
            'negative price' => ['selling_price', '-1'],
            'malformed price' => ['selling_price', 'abc'],
            'extra decimal places' => ['cost_price', '12.345'],
            'price outside decimal range' => ['selling_price', '10000000000'],
            'negative threshold' => ['minimum_stock_level', -1],
            'fractional threshold' => ['minimum_stock_level', 1.5],
            'threshold outside integer range' => ['minimum_stock_level', 4294967296],
        ];
    }

    private function productInput(array $overrides = []): array
    {
        return [
            'name' => 'Keyboard',
            'category_id' => Category::create(['name' => 'Accessories'])->id,
            'sku' => 'KEY-01',
            'cost_price' => '20.10',
            'selling_price' => '30',
            'minimum_stock_level' => 5,
            ...$overrides,
        ];
    }
}
