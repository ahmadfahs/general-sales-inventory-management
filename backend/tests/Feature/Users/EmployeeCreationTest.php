<?php

namespace Tests\Feature\Users;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class EmployeeCreationTest extends TestCase
{
    // Rebuilds the test database for every test, so tests never affect each other.
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Makes test requests look like they come from the React app (same as SCRUM-6 tests).
        $this->withHeader('Referer', 'http://localhost:3000');
    }

    // A valid request body that tests reuse. Each test can override single fields.
    private function validData(array $overrides = []): array
    {
        return array_merge([
            'name' => 'New Employee',
            'email' => 'employee@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ], $overrides);
    }

    public function test_owner_can_create_an_employee_account(): void
    {
        $owner = User::factory()->owner()->create();

        $response = $this->actingAs($owner)
            ->postJson('/api/users', $this->validData());

        // 201 = created. The body follows the TDD format: message + data.
        $response->assertCreated()
            ->assertJsonPath('message', 'Employee account created successfully')
            ->assertJsonPath('data.user.name', 'New Employee')
            ->assertJsonPath('data.user.email', 'employee@example.com')
            ->assertJsonPath('data.user.is_owner', false)
            ->assertJsonPath('data.user.is_active', true)
            // Nothing secret may leave the API (PRD R1, TDD 5.13).
            ->assertJsonMissingPath('data.user.password')
            ->assertJsonMissingPath('data.user.remember_token');

        $employee = User::where('email', 'employee@example.com')->firstOrFail();

        $this->assertFalse($employee->is_owner);
        $this->assertTrue($employee->is_active);
        // The password must be stored hashed, never as plain text.
        $this->assertNotSame('password123', $employee->password);
        $this->assertTrue(Hash::check('password123', $employee->password));
    }

    public function test_request_cannot_set_owner_or_active_flags(): void
    {
        $owner = User::factory()->owner()->create();

        // Someone tries to create a second Owner, or a disabled account, through the API.
        $this->actingAs($owner)
            ->postJson('/api/users', $this->validData([
                'is_owner' => true,
                'is_active' => false,
            ]))
            ->assertCreated();

        // The extra fields are ignored: the new account is always a normal active employee.
        $employee = User::where('email', 'employee@example.com')->firstOrFail();
        $this->assertFalse($employee->is_owner);
        $this->assertTrue($employee->is_active);
    }

    public function test_employee_cannot_create_accounts(): void
    {
        // An ordinary employee (is_owner = false) is logged in.
        $employee = User::factory()->create();

        $this->actingAs($employee)
            ->postJson('/api/users', $this->validData())
            ->assertForbidden();

        // Only the employee exists; nothing new was created.
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseMissing('users', ['email' => 'employee@example.com']);
    }

    public function test_employee_is_rejected_before_validation(): void
    {
        $existing = User::factory()->create(['email' => 'taken@example.com']);

        // An employee sends an email that is already taken. Validation alone would answer
        // 422 ("already taken"), which reveals which emails have accounts.
        // The Owner check must come first, so the answer is 403.
        $this->actingAs($existing)
            ->postJson('/api/users', $this->validData(['email' => 'taken@example.com']))
            ->assertForbidden();

        // Even an empty request gets 403, not a list of validation errors.
        $this->actingAs($existing)
            ->postJson('/api/users', [])
            ->assertForbidden();
    }

    public function test_guest_cannot_create_accounts(): void
    {
        // Nobody is logged in: 401 (TDD 7.8, unauthenticated API request).
        $this->postJson('/api/users', $this->validData())
            ->assertUnauthorized();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_employee_email_must_be_unique(): void
    {
        $owner = User::factory()->owner()->create();
        User::factory()->create(['email' => 'employee@example.com']);

        // Same email as an existing account: 422 with the error on the email field (PRD AC 4).
        $this->actingAs($owner)
            ->postJson('/api/users', $this->validData())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        // Only the Owner and the existing employee exist.
        $this->assertDatabaseCount('users', 2);
    }

    #[DataProvider('invalidEmployeeData')]
    public function test_creation_validates_the_input(array $overrides, string $field): void
    {
        $owner = User::factory()->owner()->create();

        // 422 = validation error, and the error must point at the bad field.
        $this->actingAs($owner)
            ->postJson('/api/users', $this->validData($overrides))
            ->assertUnprocessable()
            ->assertJsonValidationErrors([$field]);

        // Nothing was saved: only the Owner exists.
        $this->assertDatabaseCount('users', 1);
    }

    // Each case: [fields to break, field that must report an error].
    public static function invalidEmployeeData(): array
    {
        return [
            'missing name' => [['name' => ''], 'name'],
            'invalid email' => [['email' => 'not-an-email'], 'email'],
            'password too short' => [['password' => 'short', 'password_confirmation' => 'short'], 'password'],
            'password not confirmed' => [['password_confirmation' => 'different123'], 'password'],
        ];
    }
}
