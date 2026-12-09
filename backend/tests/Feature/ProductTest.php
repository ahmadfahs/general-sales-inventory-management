<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\SaleItem;
use App\Models\StockMovement;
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

    public function test_an_authenticated_user_can_soft_delete_a_product_without_breaking_history(): void
    {
        $product = Product::factory()->create();
        $saleItem = SaleItem::factory()->create(['product_id' => $product->id]);
        $movement = new StockMovement;
        $movement->forceFill([
            'product_id' => $product->id,
            'user_id' => User::factory()->create()->id,
            'type' => 'stock_in', 'quantity' => 2, 'before_quantity' => 0, 'after_quantity' => 2,
        ])->save();

        $this->actingAs(User::factory()->create(), 'sanctum')
            ->deleteJson('/api/products/'.$product->id)
            ->assertOk()->assertJsonPath('data', null);

        $this->assertSoftDeleted('products', ['id' => $product->id]);
        $this->assertDatabaseHas('sale_items', ['id' => $saleItem->id, 'product_id' => $product->id]);
        $this->assertDatabaseHas('stock_movements', ['id' => $movement->id, 'product_id' => $product->id]);
        $this->assertSame($product->id, $saleItem->fresh()->product->id);
        $this->assertSame($product->id, $movement->fresh()->product->id);
        $this->getJson('/api/products')->assertOk()->assertJsonMissing(['id' => $product->id]);
        $this->getJson('/api/products?search='.$product->sku)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_guests_cannot_delete_products(): void
    {
        $product = Product::factory()->create();
        $this->deleteJson('/api/products/'.$product->id)->assertUnauthorized();
        $this->assertDatabaseHas('products', ['id' => $product->id, 'deleted_at' => null]);
    }

    public function test_required_fields_are_reported_together(): void
    {
        $this->actingAs(User::factory()->create())
            ->postJson('/api/products', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'category_id', 'sku', 'cost_price', 'selling_price', 'minimum_stock_level'])
            ->assertJsonMissingValidationErrors('barcode');
    }

    #[DataProvider('searchableFields')]
    public function test_search_matches_a_case_insensitive_substring_in_each_catalog_field(string $search): void
    {
        $input = $this->productInput();
        $match = Product::create([
            ...$input,
            'name' => 'Wireless Mouse',
            'sku' => 'ACC-M42',
            'barcode' => '000567890',
        ]);
        Product::create($input);

        $this->actingAs(User::factory()->create())
            ->getJson('/api/products?'.http_build_query(['search' => "  {$search}  "]))
            ->assertOk()
            ->assertJsonPath('message', 'Products retrieved successfully.')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $match->id)
            ->assertJsonPath('data.0.barcode', '000567890');
    }

    /** @return array<string, array{string}> Terms that each match only one searchable field. */
    public static function searchableFields(): array
    {
        return [
            'name' => ['LESS mOU'],
            'SKU' => ['c-M4'],
            'barcode with leading zeroes' => ['00056'],
        ];
    }

    public function test_search_orders_matches_by_id_and_excludes_soft_deleted_products(): void
    {
        // Arrange matches through both name and SKU, with a deleted match between them.
        $input = $this->productInput();
        $first = Product::create([...$input, 'sku' => 'INK-01']);
        Product::create([...$input, 'name' => 'Ink cartridges', 'sku' => 'CARTRIDGE-01'])->delete();
        $second = Product::create([...$input, 'name' => 'Ink bottles']);
        Product::create([...$input, 'sku' => 'PAPER-01']);

        $this->actingAs(User::factory()->create())
            ->getJson('/api/products?search=ink')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $first->id)
            ->assertJsonPath('data.1.id', $second->id);
    }

    public function test_search_treats_like_metacharacters_literally(): void
    {
        // Include similar values that would match if percent or underscore were wildcards.
        $input = $this->productInput();
        $percent = Product::create([...$input, 'name' => '100% cotton', 'sku' => 'COTTON']);
        $underscore = Product::create([...$input, 'sku' => 'PART_42']);
        $escape = Product::create([...$input, 'name' => 'Bonus! item', 'sku' => 'BONUS']);
        Product::create([...$input, 'name' => '1000 cotton', 'sku' => 'PARTX42']);
        $this->actingAs(User::factory()->create());

        foreach (['%' => $percent, '_' => $underscore, '!' => $escape] as $search => $product) {
            $this->getJson('/api/products?'.http_build_query(['search' => $search]))
                ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $product->id);
        }
    }

    public function test_no_matches_and_clearing_search_return_the_expected_lists(): void
    {
        $input = $this->productInput();
        Product::create($input);
        Product::create([...$input, 'name' => 'Monitor', 'sku' => 'MON-01']);
        $this->actingAs(User::factory()->create());
        $default = $this->getJson('/api/products')->assertOk()->assertJsonCount(2, 'data')->json();

        $this->getJson('/api/products?search=monitor')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/products?search=unmatched')->assertOk()->assertExactJson([
            'message' => 'Products retrieved successfully.',
            'data' => [],
        ]);

        // Compare each way to clear the search with the original response, including its order.
        foreach (['', " \t ", "\u{00A0}"] as $empty) {
            $this->getJson('/api/products?'.http_build_query(['search' => $empty]))
                ->assertOk()->assertExactJson($default);
        }
        $this->getJson('/api/products')->assertOk()->assertExactJson($default);
    }

    public function test_search_accepts_255_characters_and_rejects_invalid_parameters(): void
    {
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/products?search='.str_repeat('a', 255))->assertOk();

        $this->getJson('/api/products?search='.str_repeat('a', 256))
            ->assertUnprocessable()->assertJsonValidationErrors('search');
        $this->getJson('/api/products?search%5B%5D=keyboard')
            ->assertUnprocessable()->assertJsonValidationErrors('search');
    }

    public function test_guests_cannot_search_products(): void
    {
        $this->getJson('/api/products?search=keyboard')->assertUnauthorized();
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
            'boolean true threshold' => ['minimum_stock_level', true],
            'boolean false threshold' => ['minimum_stock_level', false],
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
