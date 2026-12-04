<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Sale;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ProductUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_employee_can_change_all_editable_fields_and_reload_the_reassigned_product(): void
    {
        $product = Product::factory()->create();
        $category = Category::factory()->create();
        $input = [
            'name' => 'Reassigned microphone',
            'category_id' => $category->id,
            'sku' => 'MIC-22',
            'barcode' => '00001234',
            'cost_price' => '12.50',
            'selling_price' => '18.75',
            'minimum_stock_level' => 8,
        ];
        $this->actingAs(User::factory()->create(['is_owner' => false]));

        $this->putJson($this->url($product), $input)->assertOk()
            ->assertJsonPath('message', 'Product updated successfully.')
            ->assertJsonPath('data.id', $product->id)
            ->assertJsonPath('data.quantity', 0)
            ->assertJsonFragment($input);

        $this->getJson('/api/products?search=MIC-22')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonFragment($input);
        $this->getJson('/api/products?search='.urlencode($product->sku))->assertOk()
            ->assertJsonCount(0, 'data');
        $this->assertDatabaseCount('products', 1);
        $this->assertSame($category->id, $product->fresh()->category_id);
    }

    public function test_unchanged_identifiers_are_valid_and_omitted_and_null_barcodes_have_different_meanings(): void
    {
        $product = Product::factory()->create(['barcode' => '000597']);
        $input = $this->input($product);
        $this->actingAs(User::factory()->create());

        $this->putJson($this->url($product), $input)->assertOk()
            ->assertJsonPath('data.sku', $product->sku)
            ->assertJsonPath('data.barcode', '000597');
        unset($input['barcode']);
        $this->putJson($this->url($product), [...$input, 'name' => 'Keep barcode'])->assertOk()
            ->assertJsonPath('data.barcode', '000597');
        $this->putJson($this->url($product), [...$input, 'barcode' => null])->assertOk()
            ->assertJsonPath('data.barcode', null);
        $this->assertNull($product->fresh()->barcode);
    }

    public function test_identifiers_belonging_to_another_product_stay_reserved_after_soft_deletion(): void
    {
        $product = Product::factory()->create();
        $other = Product::factory()->create();
        $this->actingAs(User::factory()->create());
        $input = [...$this->input($product), 'sku' => $other->sku, 'barcode' => $other->barcode];

        foreach ([false, true] as $deleted) {
            if ($deleted) {
                $other->delete();
            }
            $this->putJson($this->url($product), $input)->assertUnprocessable()
                ->assertJsonPath('errors.sku.0', 'This SKU is already in use.')
                ->assertJsonPath('errors.barcode.0', 'This barcode is already in use.');
        }

        $this->assertSame($product->sku, $product->fresh()->sku);
        $this->assertSame($product->barcode, $product->fresh()->barcode);
    }

    public function test_a_submitted_id_cannot_change_which_product_is_excluded_from_uniqueness_validation(): void
    {
        $product = Product::factory()->create();
        $other = Product::factory()->create();
        $this->actingAs(User::factory()->create());

        $this->putJson($this->url($product), [
            ...$this->input($product),
            'id' => $other->id,
            'sku' => $other->sku,
        ])->assertUnprocessable()->assertJsonValidationErrors(['id', 'sku']);
        $this->assertSame($product->sku, $product->fresh()->sku);
    }

    public function test_an_update_requires_all_non_optional_catalog_fields(): void
    {
        $product = Product::factory()->create();
        $this->actingAs(User::factory()->create())
            ->putJson($this->url($product), [])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'category_id', 'sku', 'cost_price', 'selling_price', 'minimum_stock_level'])
            ->assertJsonMissingValidationErrors('barcode');
    }

    #[DataProvider('invalidFields')]
    public function test_invalid_edit_values_do_not_change_the_product(string $field, mixed $value): void
    {
        $product = Product::factory()->create();
        $before = $product->fresh()->getAttributes();
        $this->actingAs(User::factory()->create())
            ->putJson($this->url($product), [...$this->input($product), $field => $value])
            ->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->assertSame($before, $product->fresh()->getAttributes());
    }

    public static function invalidFields(): array
    {
        return [
            'blank name' => ['name', ' '],
            'missing category' => ['category_id', 999999],
            'negative cost' => ['cost_price', '-0.01'],
            'negative selling price' => ['selling_price', '-1'],
            'too many decimal places' => ['selling_price', '10.009'],
            'negative stock threshold' => ['minimum_stock_level', -1],
            'boolean true stock threshold' => ['minimum_stock_level', true],
            'boolean false stock threshold' => ['minimum_stock_level', false],
            'fractional stock threshold' => ['minimum_stock_level', 1.5],
            'stock threshold over storage limit' => ['minimum_stock_level', 4294967296],
            'numeric barcode' => ['barcode', 597],
            'stock' => ['quantity', 100],
            'soft-delete timestamp' => ['deleted_at', null],
            'product description' => ['description', 'Not part of this form'],
            'creation timestamp' => ['created_at', '2026-01-01'],
        ];
    }

    public function test_guests_are_denied_and_signed_in_users_cannot_edit_missing_or_deleted_products(): void
    {
        $product = Product::factory()->create();
        $input = $this->input($product);
        $this->putJson($this->url($product), $input)->assertUnauthorized();

        $product->delete();
        $this->actingAs(User::factory()->create());
        $this->putJson('/api/products/999999', $input)->assertNotFound();
        $this->putJson($this->url($product), [...$input, 'name' => 'Not saved'])->assertNotFound();
        $this->assertSoftDeleted($product);
        $this->assertSame($product->name, Product::withTrashed()->findOrFail($product->id)->name);
    }

    public function test_editing_current_prices_preserves_sale_totals_and_inventory_history(): void
    {
        $user = User::factory()->create();
        $product = Product::factory()->create(['selling_price' => '15.00', 'quantity' => 7]);
        $sale = Sale::create([
            'user_id' => $user->id, 'sale_number' => 'HISTORY-01',
            'total_amount' => '30.00', 'payment_method' => 'cash',
        ]);
        $item = $sale->saleItems()->create([
            'product_id' => $product->id, 'quantity' => 2,
            'unit_price' => '15.00', 'subtotal' => '30.00',
        ]);
        $movement = StockMovement::create([
            'user_id' => $user->id, 'product_id' => $product->id, 'type' => 'stock_in',
            'quantity' => 7, 'quantity_before' => 0, 'quantity_after' => 7,
        ]);
        $movementBefore = $movement->fresh()->getAttributes();

        $this->actingAs($user)->putJson($this->url($product), [
            ...$this->input($product), 'cost_price' => '8.50', 'selling_price' => '25.00',
        ])->assertOk()->assertJsonPath('data.selling_price', '25.00')->assertJsonPath('data.quantity', 7);

        $this->assertSame('15.00', $item->fresh()->unit_price);
        $this->assertSame('30.00', $item->fresh()->subtotal);
        $this->assertSame('30.00', $sale->fresh()->total_amount);
        $this->assertSame(7, $product->fresh()->quantity);
        $this->assertSame($movementBefore, $movement->fresh()->getAttributes());
        $this->assertDatabaseCount('stock_movements', 1);
    }

    #[DataProvider('identifierFields')]
    public function test_identifier_claimed_after_validation_returns_a_field_error(string $field, string $value): void
    {
        $product = Product::factory()->create();
        $other = Product::factory()->create();
        $connection = $product->getConnection();

        // Place the competing change after request validation but before the update savepoint.
        $connection->beforeStartingTransaction(function () use ($other, $field, $value): void {
            $other->update([$field => $value]);
        });

        $this->actingAs(User::factory()->create())->putJson($this->url($product), [
            ...$this->input($product), $field => $value,
        ])->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->assertSame($value, $other->fresh()->{$field});
        $this->assertSame($product->{$field}, $product->fresh()->{$field});
    }

    public static function identifierFields(): array
    {
        return ['SKU' => ['sku', 'RACE-SKU'], 'barcode' => ['barcode', '0006842']];
    }

    public function test_an_inventory_write_after_route_binding_is_preserved(): void
    {
        $product = Product::factory()->create(['quantity' => 7]);
        $connection = $product->getConnection();
        $connection->beforeStartingTransaction(function () use ($connection, $product): void {
            $connection->table('products')->where('id', $product->id)->update(['quantity' => 12]);
        });

        $this->actingAs(User::factory()->create())
            ->putJson($this->url($product), [...$this->input($product), 'name' => 'After receipt'])
            ->assertOk()->assertJsonPath('data.quantity', 12);
        $this->assertSame(12, $product->fresh()->quantity);
    }

    public function test_a_product_deleted_after_route_binding_is_not_updated(): void
    {
        $product = Product::factory()->create();
        $product->getConnection()->beforeStartingTransaction(function () use ($product): void {
            $product->delete();
        });

        $this->actingAs(User::factory()->create())
            ->putJson($this->url($product), [...$this->input($product), 'name' => 'Not saved'])
            ->assertNotFound();
        $this->assertSame($product->name, Product::withTrashed()->findOrFail($product->id)->name);
    }

    private function input(Product $product): array
    {
        return $product->only([
            'name', 'category_id', 'sku', 'barcode', 'cost_price', 'selling_price', 'minimum_stock_level',
        ]);
    }

    private function url(Product $product): string
    {
        return "/api/products/{$product->id}";
    }
}
