<?php

namespace App\Http\Requests\Users;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class StoreEmployeeRequest extends FormRequest
{
    // Laravel calls authorize() BEFORE it validates any field.
    // Only the Store Owner may create accounts (TDD 5.3 and 7.6).
    // Checking first means an employee cannot use validation messages
    // (like "email already taken") to find out which emails have accounts.
    public function authorize(): bool
    {
        return $this->user()?->is_owner === true;
    }

    // Gives the 403 a clear message (TDD 7.8: unauthorized account management = 403).
    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Only the Store Owner can create employee accounts.');
    }

    // Same rules as the Owner setup (approved): name, unique email, password min 8 + confirmation.
    // Fields not listed here, such as is_owner and is_active, are never validated or used.
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ];
    }
}
