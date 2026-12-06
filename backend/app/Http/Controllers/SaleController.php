<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreSaleRequest;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SaleController extends Controller
{
    public function store(StoreSaleRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $userId = $request->user()->id;
        $payloadHash = $this->payloadHash($validated);

        // Check whether this checkout was already completed.
        $existingSale = Sale::where('user_id', $userId)
            ->where('idempotency_key', $validated['idempotency_key'])
            ->first();

        if ($existingSale) {
            return $this->existingSaleResponse($existingSale, $payloadHash);
        }

        try {
            $sale = DB::transaction(function () use (
                $validated,
                $userId,
                $payloadHash
            ) {
                // Check again inside the transaction to handle concurrent requests.
                $existingSale = Sale::where('user_id', $userId)
                    ->where('idempotency_key', $validated['idempotency_key'])
                    ->lockForUpdate()
                    ->first();

                if ($existingSale) {
                    return $this->existingSaleResponse(
                        $existingSale,
                        $payloadHash
                    );
                }

                // Lock products in ascending ID order to reduce deadlock risk.
                $productIds = collect($validated['items'])
                    ->pluck('product_id')
                    ->unique()
                    ->sort()
                    ->values();

                $products = Product::whereIn('id', $productIds)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                $saleItems = [];
                $totalAmount = 0;

                foreach ($validated['items'] as $item) {
                    $product = $products->get($item['product_id']);

                    if (!$product) {
                        throw ValidationException::withMessages([
                            'items' => ['Product not found or inactive.'],
                        ]);
                    }

                    $quantity = $item['quantity'];

                    if ($product->quantity < $quantity) {
                        throw ValidationException::withMessages([
                            'items' => [
                                "Not enough stock for {$product->name}.",
                            ],
                        ]);
                    }

                    // Always use the current database selling price.
                    $unitPrice = (float) $product->selling_price;
                    $subtotal = round($unitPrice * $quantity, 2);
                    $totalAmount += $subtotal;

                    $saleItems[] = [
                        'product' => $product,
                        'quantity' => $quantity,
                        'unit_price' => $unitPrice,
                        'subtotal' => $subtotal,
                    ];
                }

                $sale = Sale::create([
                    'user_id' => $userId,
                    'sale_number' => $this->generateSaleNumber(),
                    'total_amount' => round($totalAmount, 2),
                    'payment_method' => $validated['payment_method'],
                    'status' => 'COMPLETED',
                    'idempotency_key' => $validated['idempotency_key'],
                    'idempotency_payload_hash' => $payloadHash,
                ]);

                foreach ($saleItems as $item) {
                    $product = $item['product'];

                    $beforeQuantity = $product->quantity;
                    $afterQuantity = $beforeQuantity - $item['quantity'];

                    SaleItem::create([
                        'sale_id' => $sale->id,
                        'product_id' => $product->id,
                        'quantity' => $item['quantity'],
                        'unit_price' => $item['unit_price'],
                        'subtotal' => $item['subtotal'],
                    ]);

                    $product->quantity = $afterQuantity;
                    $product->save();

                    StockMovement::create([
                        'product_id' => $product->id,
                        'user_id' => $userId,
                        'type' => 'SALE',
                        'quantity' => $item['quantity'],
                        'before_quantity' => $beforeQuantity,
                        'after_quantity' => $afterQuantity,
                        'reason' => 'Stock deducted after sale',
                        'reference_type' => 'sale',
                        'reference_id' => $sale->id,
                    ]);
                }

                return $sale;
            }, 3);

        } catch (UniqueConstraintViolationException $exception) {
            // Another request may have created this checkout first.
            $existingSale = Sale::where('user_id', $userId)
                ->where('idempotency_key', $validated['idempotency_key'])
                ->first();

            if ($existingSale) {
                return $this->existingSaleResponse(
                    $existingSale,
                    $payloadHash
                );
            }

            throw $exception;

        } catch (ValidationException $exception) {
            // Check whether another concurrent request completed this checkout.
            $existingSale = Sale::where('user_id', $userId)
                ->where('idempotency_key', $validated['idempotency_key'])
                ->first();

            if ($existingSale) {
                return $this->existingSaleResponse(
                    $existingSale,
                    $payloadHash
                );
            }

            throw $exception;
        }

        if ($sale instanceof JsonResponse) {
            return $sale;
        }

        return $this->saleResponse($sale, 201);
    }

    private function existingSaleResponse(
        Sale $sale,
        string $payloadHash
    ): JsonResponse {
        if (
            !is_string($sale->idempotency_payload_hash)
            || !hash_equals(
                $sale->idempotency_payload_hash,
                $payloadHash
            )
        ) {
            return response()->json([
                'message' => 'This idempotency key has already been used for a different checkout.',
            ], 409);
        }

        return $this->saleResponse($sale, 200);
    }

    private function saleResponse(
        Sale $sale,
        int $status
    ): JsonResponse {
        $sale->loadMissing('saleItems.product');

        return response()->json([
            'message' => 'Sale completed successfully.',
            'data' => [
                'sale_number' => $sale->sale_number,
                'total_amount' => $sale->total_amount,
                'payment_method' => $sale->payment_method,
                'status' => $sale->status,
                'items' => $sale->saleItems->map(
                    fn (SaleItem $item): array => [
                        'product_id' => (int) $item->product_id,
                        'product_name' => $item->product?->name ?? 'Deleted product',
                        'quantity' => (int) $item->quantity,
                        'unit_price' => $item->unit_price,
                        'subtotal' => $item->subtotal,
                    ]
                )->values(),
            ],
        ], $status);
    }

    private function payloadHash(array $validated): string
    {
        $canonicalPayload = [
            'payment_method' => $validated['payment_method'],
            'items' => array_map(
                static fn (array $item): array => [
                    'product_id' => (int) $item['product_id'],
                    'quantity' => (int) $item['quantity'],
                ],
                $validated['items']
            ),
        ];

        return hash(
            'sha256',
            json_encode($canonicalPayload, JSON_THROW_ON_ERROR)
        );
    }

    private function generateSaleNumber(): string
    {
        do {
            $saleNumber = 'SALE-' . now()->format('Ymd') . '-'
                . strtoupper(Str::random(8));
        } while (Sale::where('sale_number', $saleNumber)->exists());

        return $saleNumber;
    }
}
