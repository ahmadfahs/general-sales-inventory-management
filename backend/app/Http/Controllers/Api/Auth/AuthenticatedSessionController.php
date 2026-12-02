<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class AuthenticatedSessionController extends Controller
{
    public function store(LoginRequest $request): JsonResponse
    {
        $credentials = $request->validated();

        $user = User::where('email', $credentials['email'])->first();

        // Use the same error for unknown emails and incorrect passwords.
        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'message' => 'The provided credentials are incorrect.',
            ], 401);
        }

        // Disabled accounts must not be allowed to sign in.
        if (!$user->is_active) {
            return response()->json([
                'message' => 'This account is disabled. Please contact the Store Owner.',
            ], 403);
        }

        // Authenticate using Laravel's session-based web guard.
        Auth::login($user);

        // Generate a new session ID after successful authentication.
        $request->session()->regenerate();

        return response()->json([
            'message' => 'Signed in successfully.',
            'data' => [
                'user' => new UserResource($user),
            ],
        ]);
    }



    public function destroy(\Illuminate\Http\Request $request): JsonResponse
    {
        // Log the user out of the web session.
        Auth::guard('web')->logout();

        // Invalidate the old session.
        $request->session()->invalidate();

        // Generate a new CSRF token.
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Signed out successfully.',
        ]);
    }

}
