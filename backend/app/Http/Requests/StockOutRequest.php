<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StockOutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('submission_id'))) {
            $this->merge(['submission_id' => strtolower($this->input('submission_id'))]);
        }
    }

    public function rules(): array
    {
        return [
            'submission_id' => ['required', 'uuid'],
            'product_id' => ['required', 'integer'],
            'quantity' => ['required', 'integer:strict', 'min:1'],
            'reason' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function messages(): array
    {
        return [
            'submission_id.required' => 'A submission ID is required. Reload the page and try again.',
            'submission_id.uuid' => 'The submission ID must be a valid UUID.',
            'product_id.required' => 'Please select a product.',
            'quantity.required' => 'Please enter a quantity.',
            'quantity.integer' => 'Quantity must be a whole number.',
            'quantity.min' => 'Quantity must be greater than zero.',
            'reason.max' => 'The reason may not be greater than 255 characters.',
        ];
    }
}
