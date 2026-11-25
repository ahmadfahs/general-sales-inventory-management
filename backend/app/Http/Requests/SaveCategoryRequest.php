<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Access is enforced by the route group's authentication middleware.
        return true;
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        // Laravel's global TrimStrings and ConvertEmptyStringsToNull middleware
        // normalize whitespace-only names before validation.
        return [
            'name' => ['required', 'string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['name.required' => 'A category name is required.'];
    }
}
