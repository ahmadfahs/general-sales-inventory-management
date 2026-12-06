<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSaleRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'idempotency_key' => $this->header('Idempotency-Key')
                ?? $this->input('idempotency_key'),
        ]);
    }

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required','integer','distinct','exists:products,id'],
            'items.*.quantity' => ['required', 'integer:strict', 'min:1'],
            'payment_method' => [
                'required',
                Rule::in(['CASH', 'CARD', 'OTHER']),
            ],
            'idempotency_key' => ['required', 'string', 'max:100'],
        ];
    }
}
