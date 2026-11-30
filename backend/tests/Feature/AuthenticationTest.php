<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Match the trusted frontend origin so Sanctum uses session auth for API requests.
        $this->withHeader('Referer', 'http://localhost:3000');
    }

    public function test_user_can_log_in_with_valid_credentials(): void
    {
        $user = User::factory()->create([
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $response = $this->postJson('/api/login', [
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $response->assertOk()
            ->assertJsonPath('message', 'Signed in successfully.')
            ->assertJsonPath('data.user.email', 'employee@example.com')
            ->assertJsonMissingPath('data.user.password');

        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_incorrect_credentials_return_unauthorized(): void
    {
        User::factory()->create([
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $this->postJson('/api/login', [
            'email' => 'employee@example.com',
            'password' => 'incorrect-password',
        ])->assertUnauthorized();

        $this->assertGuest('web');
    }

    public function test_login_is_throttled_after_five_requests_and_recovers_after_a_minute(): void
    {
        User::factory()->create([
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $credentials = [
            'email' => 'employee@example.com',
            'password' => 'incorrect-password',
        ];

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/login', $credentials)->assertUnauthorized();
        }

        // Even correct credentials must be blocked once the limit is reached.
        $credentials['password'] = 'password123';
        $this->postJson('/api/login', $credentials)
            ->assertStatus(429)
            ->assertHeader('Retry-After');
        $this->assertGuest('web');

        $this->travel(61)->seconds();

        $this->postJson('/api/login', $credentials)->assertOk();
        $this->assertAuthenticated('web');
    }

    public function test_disabled_user_cannot_log_in(): void
    {
        User::factory()->disabled()->create([
            'email' => 'disabled@example.com',
            'password' => 'password123',
        ]);

        $this->postJson('/api/login', [
            'email' => 'disabled@example.com',
            'password' => 'password123',
        ])->assertForbidden();

        $this->assertGuest('web');
    }

    public function test_authenticated_user_can_log_out_successfully(): void
    {
        $user = User::factory()->create([
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $this->postJson('/api/login', [
            'email' => 'employee@example.com',
            'password' => 'password123',
        ])->assertOk();

        $this->assertAuthenticatedAs($user, 'web');

        $this->postJson('/api/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Signed out successfully.');

        $this->assertGuest('web');
    }

    public function test_guest_cannot_log_out(): void
    {
        $this->postJson('/api/logout')->assertUnauthorized();
    }

    public function test_successful_login_authenticates_the_correct_user(): void
    {
        User::factory()->create([
            'email' => 'other@example.com',
            'password' => 'password123',
        ]);
        $user = User::factory()->create([
            'email' => 'selected@example.com',
            'password' => 'password123',
        ]);

        $this->postJson('/api/login', [
            'email' => 'selected@example.com',
            'password' => 'password123',
        ])->assertOk();

        $this->assertAuthenticatedAs($user, 'web');
        $this->getJson('/api/user')->assertOk()->assertJsonPath('email', 'selected@example.com');
    }

    public function test_successful_logout_invalidates_the_authenticated_session(): void
    {
        $user = User::factory()->create([
            'email' => 'employee@example.com',
            'password' => 'password123',
        ]);

        $this->postJson('/api/login', [
            'email' => 'employee@example.com',
            'password' => 'password123',
        ])->assertOk();

        $this->assertAuthenticatedAs($user, 'web');
        $sessionIdBeforeLogout = $this->app['session']->driver()->getId();

        $this->postJson('/api/logout')->assertOk();

        $sessionIdAfterLogout = $this->app['session']->driver()->getId();

        $this->assertNotSame($sessionIdBeforeLogout, $sessionIdAfterLogout);
        $this->assertArrayNotHasKey(
            $this->app['auth']->guard('web')->getName(),
            $this->app['session']->driver()->all(),
        );
        $this->assertGuest('web');

        // Each HTTP request in this test reuses the application container.
        // Resolve fresh guards as a separate request would before checking the protected endpoint.
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/user')->assertUnauthorized();
    }
}
