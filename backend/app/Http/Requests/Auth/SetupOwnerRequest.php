<?php

namespace App\Http\Requests\Auth;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class SetupOwnerRequest extends FormRequest
{
    // Laravel calls authorize() BEFORE it validates any field.
    // Setup is only allowed while no Store Owner exists (TDD 2.6 and 5.2).
    // If an Owner exists we answer 403 right away, so a stranger cannot use the
    // validation messages (like "email already taken") to discover which
    // emails have accounts.
    public function authorize(): bool
    {
        return ! User::where('is_owner', true)->exists();
    }

    // Keeps the 403 message the same as the old controller message.
    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Initial setup has already been completed.');
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            // unique:users keeps emails unique across the installation (TDD 4.1).
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            // "confirmed" requires a matching password_confirmation field.
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ];
    }
}
