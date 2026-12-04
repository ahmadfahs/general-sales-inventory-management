<?php

namespace App\Http\Requests;

use App\Models\Product;
use Illuminate\Validation\Rules\Unique;
use Illuminate\Validation\Validator;

class UpdateProductRequest extends StoreProductRequest
{
    /** Reject fields outside the catalog form, even when their value is null. */
    public function after(): array
    {
        $editableFields = array_keys($this->rules());

        return [
            function (Validator $validator) use ($editableFields): void {
                foreach (array_diff(array_keys($validator->getData()), $editableFields) as $field) {
                    $validator->errors()->add($field, 'This field cannot be updated through the catalog.');
                }
            },
        ];
    }

    /** @return array{sku: Unique, barcode: Unique} */
    protected function uniqueIdentifiers(): array
    {
        /** @var Product $product */
        $product = $this->route('product');
        $identifiers = parent::uniqueIdentifiers();

        // Only the bound product may keep its identifiers, regardless of submitted input.
        return [
            'sku' => $identifiers['sku']->ignore($product),
            'barcode' => $identifiers['barcode']->ignore($product),
        ];
    }
}
