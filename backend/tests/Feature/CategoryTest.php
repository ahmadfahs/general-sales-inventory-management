<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CategoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_list_create_or_edit_categories(): void
    {
        $category = Category::create(['name' => 'Original']);

        $this->getJson('/api/categories')->assertUnauthorized();
        $this->postJson('/api/categories', ['name' => 'New'])->assertUnauthorized();
        $this->putJson('/api/categories/'.$category->id, ['name' => 'Changed'])->assertUnauthorized();
        $this->deleteJson('/api/categories/'.$category->id)->assertUnauthorized();
        $this->assertDatabaseCount('categories', 1);
        $this->assertSame('Original', $category->fresh()->name);
    }

    public function test_an_empty_category_can_be_deleted(): void
    {
        $category = Category::create(['name' => 'Unused']);
        $this->actingAs(User::factory()->create(), 'sanctum')
            ->deleteJson('/api/categories/'.$category->id)
            ->assertOk()->assertJsonPath('data', null);
        $this->assertDatabaseMissing('categories', ['id' => $category->id]);
    }

    public function test_category_deletion_is_rejected_for_active_and_soft_deleted_products(): void
    {
        $category = Category::create(['name' => 'Occupied']);
        $active = Product::factory()->create(['category_id' => $category->id]);
        $deleted = Product::factory()->create(['category_id' => $category->id]);
        $deleted->delete();
        $this->actingAs(User::factory()->create(), 'sanctum');

        $this->deleteJson('/api/categories/'.$category->id)->assertConflict()
            ->assertJsonPath('message', 'This category still has products assigned. Reassign the products before deleting the category.');
        $active->delete();
        $this->deleteJson('/api/categories/'.$category->id)->assertConflict();
        $this->assertDatabaseHas('categories', ['id' => $category->id]);
    }

    public function test_api_errors_are_json_even_without_an_accept_header(): void
    {
        $this->get('/api/categories')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');

        $this->actingAs(User::factory()->create());
        $this->post('/api/categories', ['name' => ' '])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->put('/api/categories/999999', ['name' => 'Missing'])->assertNotFound()->assertJsonStructure(['message']);
    }

    public function test_an_authenticated_user_can_list_categories_in_id_order(): void
    {
        $first = Category::create(['name' => 'Electronics', 'description' => 'Devices']);
        $second = Category::create(['name' => 'Clothing']);

        $this->actingAs(User::factory()->create())
            ->getJson('/api/categories')
            ->assertOk()
            ->assertJsonStructure(['message', 'data' => [['id', 'name', 'description', 'created_at', 'updated_at']]])
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $first->id)
            ->assertJsonPath('data.0.description', 'Devices')
            ->assertJsonPath('data.1.id', $second->id);
    }

    public function test_the_category_list_can_be_empty(): void
    {
        $this->actingAs(User::factory()->create())
            ->getJson('/api/categories')->assertOk()->assertExactJson([
                'message' => 'Categories retrieved successfully.',
                'data' => [],
            ]);
    }

    public function test_a_created_category_is_trimmed_and_persists_for_other_users(): void
    {
        $this->actingAs(User::factory()->create());
        $response = $this->postJson('/api/categories', ['name' => '  Electronics  '])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Electronics')
            ->assertJsonPath('data.description', null)
            ->assertJsonStructure(['message', 'data' => ['id', 'created_at', 'updated_at']]);

        $id = $response->json('data.id');
        $this->assertDatabaseHas('categories', ['id' => $id, 'name' => 'Electronics', 'description' => null]);
        $this->actingAs(User::factory()->create())
            ->getJson('/api/categories')->assertOk()->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.name', 'Electronics');
    }

    public function test_editing_preserves_the_category_id_description_and_other_categories(): void
    {
        $category = Category::create(['name' => 'Original', 'description' => 'Keep this description']);
        $other = Category::create(['name' => 'Unchanged']);
        $this->actingAs(User::factory()->create());

        $this->putJson('/api/categories/'.$category->id, [
            'name' => '  Updated  ',
            'id' => $other->id,
            'description' => 'Unapproved change',
        ])->assertOk()->assertJsonPath('data.id', $category->id)
            ->assertJsonPath('data.name', 'Updated')
            ->assertJsonPath('data.description', 'Keep this description');

        $this->assertDatabaseCount('categories', 2);
        $this->assertDatabaseHas('categories', ['id' => $category->id, 'name' => 'Updated', 'description' => 'Keep this description']);
        $this->assertSame('Unchanged', $other->fresh()->name);
        $this->getJson('/api/categories')->assertOk()->assertJsonPath('data.0.name', 'Updated');
    }

    #[DataProvider('invalidNames')]
    public function test_invalid_names_are_rejected_on_create_and_update(array $payload): void
    {
        $category = Category::create(['name' => 'Original']);
        $this->actingAs(User::factory()->create());

        $this->postJson('/api/categories', $payload)->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->putJson('/api/categories/'.$category->id, $payload)->assertUnprocessable()->assertJsonValidationErrors('name');

        $this->assertDatabaseCount('categories', 1);
        $this->assertSame('Original', $category->fresh()->name);
    }

    public static function invalidNames(): array
    {
        return [
            'missing' => [[]],
            'null' => [['name' => null]],
            'empty' => [['name' => '']],
            'spaces' => [['name' => '   ']],
            'tabs and newlines' => [['name' => "\t\n\r"]],
            'unicode whitespace' => [['name' => "\u{00A0}\u{2003}"]],
            'number' => [['name' => 123]],
            'boolean' => [['name' => true]],
            'array' => [['name' => ['Invalid']]],
            'too long' => [['name' => str_repeat('a', 256)]],
        ];
    }

    public function test_a_255_character_name_is_accepted(): void
    {
        $name = str_repeat('a', 255);
        $this->actingAs(User::factory()->create())
            ->postJson('/api/categories', ['name' => $name])->assertCreated()->assertJsonPath('data.name', $name);
    }

    public function test_duplicate_names_are_allowed_on_create_and_update(): void
    {
        Category::create(['name' => 'Same']);
        $this->actingAs(User::factory()->create());
        $this->postJson('/api/categories', ['name' => 'Same'])->assertCreated();
        $category = Category::create(['name' => 'Different']);
        $this->putJson('/api/categories/'.$category->id, ['name' => 'Same'])->assertOk();
        $this->assertSame(3, Category::where('name', 'Same')->count());
    }

    public function test_editing_a_missing_category_returns_not_found_without_creating_one(): void
    {
        $this->actingAs(User::factory()->create())
            ->putJson('/api/categories/999999', ['name' => 'Missing'])->assertNotFound()->assertJsonStructure(['message']);
        $this->assertDatabaseCount('categories', 0);
    }
}
