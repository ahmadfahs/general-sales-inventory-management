<?php
namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StockInRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    
public function rules(): array
{
    return [
        'product_id' => [
            'required',
            'integer',
            Rule::exists('products', 'id')->whereNull('deleted_at'),
        ],

        'quantity' => [
            'required',
            'integer',
            'min:1',
        ],
    ];
}


    public function messages(): array
    {
        return [
            'product_id.required' => 'Please select a product.',
            'product_id.exists' => 'The selected product does not exist.',
            'quantity.required' => 'Please enter a quantity.',
            'quantity.integer' => 'Quantity must be a whole number.',
            'quantity.min' => 'Quantity must be greater than zero.',
        ];
    }
}
