<?php
namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class SetupOwnerRequest extends FormRequest
{
    // Setup is public (nobody is logged in yet), so everyone may send this request.
    // The "already initialized" rule is checked in the controller.
    public function authorize(): bool
    {
        return true;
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
