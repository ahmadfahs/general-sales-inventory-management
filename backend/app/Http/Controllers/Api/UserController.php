<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Users\StoreEmployeeRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class UserController extends Controller
{
    // POST /api/users: the Store Owner creates an employee account.
    // (Listing, editing and disabling accounts are separate stories.)
    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        // Only the validated fields are used; anything else in the request is ignored.
        $data = $request->safe()->only(['name', 'email', 'password']);

        $employee = new User($data);

        // is_owner and is_active are not mass-assignable on purpose,
        // so they are set explicitly here. An employee is never an Owner (TDD 4.1)
        // and starts active.
        $employee->is_owner = false;
        $employee->is_active = true;
        $employee->save(); // the "hashed" cast hashes the password on save

        return response()->json([
            'message' => 'Employee account created successfully',
            'data' => [
                'user' => new UserResource($employee),
            ],
        ], 201);
    }
}
