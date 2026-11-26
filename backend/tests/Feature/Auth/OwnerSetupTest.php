<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class OwnerSetupTest extends TestCase
{
    // Rebuilds the test database for every test, so tests never affect each other.
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Sanctum only starts a session for requests that come from a trusted
        // frontend. This Referer makes our test requests look like they come
        // from the React app, so cookie login works in tests.
        $this->withHeader('Referer', 'http://localhost:3000');
    }

    // A valid request body that we reuse. Each test can override single fields.
    private function validData(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Store Owner',
            'email' => 'owner@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ], $overrides);
    }

    public function test_owner_can_be_created_during_first_setup(): void
    {
        $response = $this->postJson('/api/setup/owner', $this->validData());

        // 201 = created. The body follows the TDD format: message + data.
        $response->assertCreated()
            ->assertJsonPath('message', 'Store Owner account created successfully')
            ->assertJsonPath('data.user.email', 'owner@example.com')
            ->assertJsonPath('data.user.is_owner', true)
            // The password (or its hash) must never be returned.
            ->assertJsonMissingPath('data.user.password');

        $owner = User::where('email', 'owner@example.com')->firstOrFail();

        $this->assertTrue($owner->is_owner);
        $this->assertTrue($owner->is_active);
        // The password must be stored hashed, never as plain text.
        $this->assertTrue(Hash::check('password123', $owner->password));
        // The owner is logged in automatically after setup.
        $this->assertAuthenticatedAs($owner);
    }

    public function test_setup_is_rejected_after_an_owner_already_exists(): void
    {
        User::factory()->owner()->create();

        $response = $this->postJson('/api/setup/owner', $this->validData([
            'email' => 'another@example.com',
        ]));

        $response->assertForbidden();
        // No second owner was created, and nobody got logged in.
        $this->assertDatabaseMissing('users', ['email' => 'another@example.com']);
        $this->assertGuest();
    }

    public function test_repeated_setup_is_rejected_before_validation(): void
    {
        User::factory()->owner()->create(['email' => 'owner@example.com']);

        // Same email as the existing Owner. Validation alone would answer 422
        // ("email already taken"), which tells a stranger that this email has an account.
        // Once an Owner exists, the answer must be 403 before any field is checked.
        $this->postJson('/api/setup/owner', $this->validData())
            ->assertForbidden();

        // Even a completely empty request must get 403, not a 422 list of errors.
        $this->postJson('/api/setup/owner', [])
            ->assertForbidden();

        // Nobody was logged in by these rejected requests.
        $this->assertGuest();
    }

    #[DataProvider('invalidSetupData')]
    public function test_setup_validates_the_input(array $overrides, string $field): void
    {
        $response = $this->postJson('/api/setup/owner', $this->validData($overrides));

        // 422 = validation error, and the error must point at the bad field.
        $response->assertUnprocessable()
            ->assertJsonValidationErrors([$field]);
        // Nothing was saved.
        $this->assertDatabaseCount('users', 0);
    }

    // Each case: [fields to break, field that must report an error].
    public static function invalidSetupData(): array
    {
        return [
            'missing name' => [['name' => ''], 'name'],
            'invalid email' => [['email' => 'not-an-email'], 'email'],
            'password too short' => [['password' => 'short', 'password_confirmation' => 'short'], 'password'],
            'password not confirmed' => [['password_confirmation' => 'different123'], 'password'],
        ];
    }
}
