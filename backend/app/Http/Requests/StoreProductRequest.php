<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Unique;

class StoreProductRequest extends FormRequest
{
    /** @return array<string, list<string|Unique|\Closure>> */
    public function rules(): array
    {
        $price = ['bail', 'required', 'regex:/\A[0-9]{1,10}(?:\.[0-9]{1,2})?\z/'];
        $identifiers = $this->uniqueIdentifiers();

        return [
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['bail', 'required', 'integer', 'min:1', 'exists:categories,id'],
            'sku' => ['bail', 'required', 'string', 'max:255', $identifiers['sku']],
            'barcode' => ['bail', 'nullable', 'string', 'max:255', $identifiers['barcode']],
            'cost_price' => $price,
            'selling_price' => $price,
            'minimum_stock_level' => [
                'bail',
                'required',
                // Laravel's integer rule accepts true as 1. Keep numeric strings compatible.
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (is_bool($value)) {
                        $fail('The minimum stock level must be a whole number.');
                    }
                },
                'integer',
                'between:0,4294967295',
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'category_id.exists' => 'Select an existing category.',
            'sku.unique' => 'This SKU is already in use.',
            'barcode.unique' => 'This barcode is already in use.',
            'cost_price.regex' => 'Enter a non-negative cost price up to 9999999999.99 with at most two decimal places.',
            'selling_price.regex' => 'Enter a non-negative selling price up to 9999999999.99 with at most two decimal places.',
        ];
    }

    public function validateUniqueIdentifiersAgain(): void
    {
        $identifiers = $this->uniqueIdentifiers();
        Validator::make($this->validated(), [
            'sku' => [$identifiers['sku']],
            'barcode' => ['nullable', $identifiers['barcode']],
        ], $this->messages())->validate();
    }

    /** @return array{sku: Unique, barcode: Unique} */
    protected function uniqueIdentifiers(): array
    {
        // Query the whole table because deleted products still reserve their identifiers.
        return [
            'sku' => Rule::unique('products', 'sku'),
            'barcode' => Rule::unique('products', 'barcode'),
        ];
    }
}
