<?php

namespace App\Http\Controllers;

use App\Http\Requests\StockOutRequest;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockOutController extends Controller
{
    public function store(StockOutRequest $request): JsonResponse
    {
        $payload = $request->validated();

        if ($movement = StockMovement::where('submission_id', $payload['submission_id'])->first()) {
            return $this->replay($movement, $request);
        }

        try {
            return DB::transaction(function () use ($request, $payload) {
                $product = Product::whereKey($payload['product_id'])->lockForUpdate()->first();
                $movement = StockMovement::where('submission_id', $payload['submission_id'])->lockForUpdate()->first();
                if ($movement) {
                    return $this->replay($movement, $request);
                }

                if (! $product) {
                    throw ValidationException::withMessages(['product_id' => ['The selected product does not exist.']]);
                }

                $before = $product->quantity;
                $removed = (int) $payload['quantity'];
                if ($removed > $before) {
                    throw ValidationException::withMessages(['quantity' => ['The quantity cannot exceed the available stock.']]);
                }

                $after = $before - $removed;
                $product->quantity = $after;
                $product->save();

                $movement = StockMovement::create([
                    'product_id' => $product->id,
                    'user_id' => $request->user()->id,
                    'type' => 'stock_out',
                    'quantity' => $removed,
                    'before_quantity' => $before,
                    'after_quantity' => $after,
                    'submission_id' => $payload['submission_id'],
                    'reason' => $payload['reason'] ?? null,
                ]);

                $receipt = [
                    'message' => 'Stock removed successfully.',
                    'product' => $product->name,
                    'before_quantity' => $before,
                    'quantity_removed' => $removed,
                    'after_quantity' => $after,
                    'movement_id' => $movement->id,
                ];
                $movement->submission_response = $receipt;
                $movement->save();

                return response()->json($receipt, 201);
            }, attempts: 3);
        } catch (UniqueConstraintViolationException $exception) {
            $movement = StockMovement::where('submission_id', $payload['submission_id'])->first();
            if (! $movement) {
                throw $exception;
            }

            return $this->replay($movement, $request);
        }
    }

    private function replay(StockMovement $movement, StockOutRequest $request): JsonResponse
    {
        if ($movement->user_id !== $request->user()->id
            || $movement->product_id !== (int) $request->validated('product_id')
            || $movement->quantity !== (int) $request->validated('quantity')
            || $movement->reason !== $request->validated('reason')) {
            return response()->json(['message' => 'This submission ID has already been used for a different stock removal.'], 409);
        }

        return response()->json($movement->submission_response, 201);
    }
}
