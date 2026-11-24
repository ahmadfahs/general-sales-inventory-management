<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\SetupOwnerRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class OwnerSetupController extends Controller
{
    public function store(SetupOwnerRequest $request): JsonResponse
    {
        // TDD 2.6 and 5.2: setup only works before the first Owner exists.
        if (User::where('is_owner', true)->exists()) {
            return response()->json([
                'message' => 'Initial setup has already been completed.',
            ], 403);
        }

        // Only these fields were validated; password_confirmation is dropped here.
        $data = $request->safe()->only(['name', 'email', 'password']);

        $owner = new User($data);

        // is_owner and is_active are NOT mass-assignable on purpose,
        // so we set them explicitly here. Only this setup code can make an owner.
        $owner->is_owner = true;
        $owner->is_active = true;
        $owner->save(); // the "hashed" cast hashes the password on save

        // Log the new owner in (session cookie), then create a fresh session id.
        // Regenerating the id protects against session fixation attacks.
        Auth::login($owner);
        $request->session()->regenerate();

        return response()->json([
            'message' => 'Store Owner account created successfully',
            'data' => [
               'user' => new UserResource($owner),
            ],
        ], 201);
    }
}
