<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Validator;

class StoreProductRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        $price = ['bail', 'required', 'regex:/\A[0-9]{1,10}(?:\.[0-9]{1,2})?\z/'];

        return [
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['bail', 'required', 'integer', 'min:1', 'exists:categories,id'],
            'sku' => ['bail', 'required', 'string', 'max:255', 'unique:products,sku'],
            'barcode' => ['bail', 'nullable', 'string', 'max:255', 'unique:products,barcode'],
            'cost_price' => $price,
            'selling_price' => $price,
            'minimum_stock_level' => ['required', 'integer', 'between:0,4294967295'],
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
        Validator::make($this->validated(), [
            'sku' => ['unique:products,sku'],
            'barcode' => ['nullable', 'unique:products,barcode'],
        ], $this->messages())->validate();
    }
}
