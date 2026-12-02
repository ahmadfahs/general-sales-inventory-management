<?php

namespace App\Http\Controllers;

use App\Http\Requests\StockInRequest;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockInController extends Controller
{
    // products.quantity and stock movement quantities use MySQL unsigned INTEGER columns.
    private const MAX_STOCK_QUANTITY = 4294967295;

    public function store(StockInRequest $request): JsonResponse
    {
        $payload = $request->validated();

        // Replay completed receipts even if the product was later renamed or deleted.
        if ($movement = StockMovement::where('receipt_id', $payload['receipt_id'])->first()) {
            return $this->replay($movement, $request);
        }

        try {
            return DB::transaction(function () use ($request, $payload) {
                $product = Product::whereKey($payload['product_id'])->lockForUpdate()->first();

                // A concurrent request may have completed while we waited for the product lock.
                $movement = StockMovement::where('receipt_id', $payload['receipt_id'])->lockForUpdate()->first();
                if ($movement) {
                    return $this->replay($movement, $request);
                }

                if (! $product) {
                    throw ValidationException::withMessages([
                        'product_id' => ['The selected product does not exist.'],
                    ]);
                }

                $before = $product->quantity;
                $received = (int) $payload['quantity'];
                // Check remaining capacity before adding, including for very large PHP integers.
                if ($received > self::MAX_STOCK_QUANTITY - $before) {
                    throw ValidationException::withMessages([
                        'quantity' => ['Receiving this quantity would exceed the maximum available stock of 4,294,967,295 units.'],
                    ]);
                }

                $after = $before + $received;
                $product->quantity = $after;
                $product->save();

                $movement = StockMovement::create([
                    'product_id' => $product->id,
                    'user_id' => $request->user()->id,
                    'type' => 'stock_in',
                    'quantity' => $received,
                    'quantity_before' => $before,
                    'quantity_after' => $after,
                    'receipt_id' => $payload['receipt_id'],
                ]);

                $receipt = [
                    'message' => 'Stock received successfully.',
                    'product' => $product->name,
                    'quantity_before' => $before,
                    'quantity_received' => $received,
                    'quantity_after' => $after,
                    'movement_id' => $movement->id,
                ];
                $movement->receipt_response = $receipt;
                $movement->save();

                return response()->json($receipt, 201);
            }, attempts: 3);
        } catch (UniqueConstraintViolationException $exception) {
            // The unique index also protects races involving different product rows.
            // The failed transaction has rolled back its product update before this read.
            $movement = StockMovement::where('receipt_id', $payload['receipt_id'])->first();
            if (! $movement) {
                throw $exception;
            }

            return $this->replay($movement, $request);
        }
    }

    private function replay(StockMovement $movement, StockInRequest $request): JsonResponse
    {
        if ($movement->user_id !== $request->user()->id
            || $movement->product_id !== (int) $request->validated('product_id')
            || $movement->quantity !== (int) $request->validated('quantity')) {
            return response()->json([
                'message' => 'This receipt ID has already been used for a different stock receipt.',
            ], 409);
        }

        return response()->json($movement->receipt_response, 201);
    }
}
