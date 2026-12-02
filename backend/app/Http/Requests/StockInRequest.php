<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StockInRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('receipt_id'))) {
            $this->merge(['receipt_id' => strtolower($this->input('receipt_id'))]);
        }
    }

    public function rules(): array
    {
        return [
            'receipt_id' => ['required', 'uuid'],
            // Existence is checked under the product lock after completed receipts are replayed.
            'product_id' => ['required', 'integer'],
            'quantity' => ['required', 'integer:strict', 'min:1'],
        ];
    }

    public function messages(): array
    {
        return [
            'receipt_id.required' => 'A receipt ID is required. Reload the page and try again.',
            'receipt_id.uuid' => 'The receipt ID must be a valid UUID.',
            'product_id.required' => 'Please select a product.',
            'quantity.required' => 'Please enter a quantity.',
            'quantity.integer' => 'Quantity must be a whole number.',
            'quantity.min' => 'Quantity must be greater than zero.',
        ];
    }
}
