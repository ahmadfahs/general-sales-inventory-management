<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // The receipt ID is a useful transaction reference; the stored retry response stays private.
        return [
            'id' => $this->id,
            'reference' => $this->receipt_id
            ?? $this->submission_id
            ?? ($this->reference_type && $this->reference_id
            ? $this->reference_type . '-' . $this->reference_id
            : null),
            'type' => $this->type,
            'quantity' => $this->quantity,
            'quantity_before' => $this->before_quantity,
            'quantity_after' => $this->after_quantity,
            'reason' => $this->reason,
            'created_at' => $this->created_at?->toIso8601String(),
            'product' => $this->product ? [
                'id' => $this->product->id,
                'name' => $this->product->name,
                'sku' => $this->product->sku,
                'deleted' => $this->product->deleted_at !== null,
            ] : null,
            'user' => $this->user ? [
                'id' => $this->user->id,
                'name' => $this->user->name,
            ] : null,
        ];
    }
}
