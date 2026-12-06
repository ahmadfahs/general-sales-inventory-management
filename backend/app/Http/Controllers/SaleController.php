<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreSaleRequest;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SaleController extends Controller
{
    public function store(StoreSaleRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $existingSale = Sale::where('user_id', $request->user()->id)
            ->where('idempotency_key', $validated['idempotency_key'])
            ->first();

        if ($existingSale) {
            if (! $this->matchesRequest($existingSale, $validated)) {
                return response()->json([
                    'message' => 'This idempotency key has already been used for a different checkout.',
                ], 409);
            }

            return $this->saleResponse($existingSale);
        }

        $sale = DB::transaction(function () use ($validated, $request) {

            $saleItems = [];
            $totalAmount = 0;

            foreach ($validated['items'] as $item) {
                $product = Product::where('id', $item['product_id'])
                    ->lockForUpdate()
                    ->first();

                if (!$product) {
                    throw ValidationException::withMessages([
                        'items' => ["Product not found or inactive."]
                    ]);
                }

                $quantity = $item['quantity'];

                if ($product->quantity < $quantity) {
                    throw ValidationException::withMessages([
                        'items' => ["Not enough stock for {$product->name}."]
                    ]);
                }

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
                'user_id' => $request->user()->id,
                'sale_number' => $this->generateSaleNumber(),
                'total_amount' => round($totalAmount, 2),
                'payment_method' => $validated['payment_method'],
                'status' => 'COMPLETED',
                'idempotency_key' => $validated['idempotency_key'],
            ]);

            foreach ($saleItems as $item) {
                $product = $item['product'];

                $before_quantity = $product->quantity;
                $after_quantity = $before_quantity - $item['quantity'];

                SaleItem::create([
                    'sale_id' => $sale->id,
                    'product_id' => $product->id,
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'subtotal' => $item['subtotal'],
                ]);

                $product->quantity = $after_quantity;
                $product->save();

                StockMovement::create([
                    'product_id' => $product->id,
                    'user_id' => $request->user()->id,
                    'type' => 'SALE',
                    'quantity' => $item['quantity'],
                    'before_quantity' => $before_quantity,
                    'after_quantity' => $after_quantity,
                    'reason' => 'Stock deducted after sale',
                    'reference_type' => 'sale',
                    'reference_id' => $sale->id,
                ]);
            }

            return $sale;
        }, 3);

        return $this->saleResponse($sale, 201);
    }

    private function saleResponse(Sale $sale, int $status = 200): JsonResponse
    {
        $sale->loadMissing('saleItems.product');

        return response()->json([
            'message' => 'Sale completed successfully.',
            'data' => [
                'sale_number' => $sale->sale_number,
                'total_amount' => $sale->total_amount,
                'payment_method' => $sale->payment_method,
                'status' => $sale->status,
                'items' => $sale->saleItems->map(fn (SaleItem $item): array => [
                    'product_id' => (int) $item->product_id,
                    'product_name' => $item->product?->name ?? '',
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'subtotal' => $item->subtotal,
                ])->values(),
            ],
        ], $status);
    }

    private function matchesRequest(Sale $sale, array $validated): bool
    {
        $sale->loadMissing('saleItems');

        $requestedItems = collect($validated['items'])
            ->map(static fn (array $item): array => [
                'product_id' => (int) $item['product_id'],
                'quantity' => (int) $item['quantity'],
            ])
            ->sortBy('product_id')
            ->values()
            ->all();

        $existingItems = $sale->saleItems
            ->map(static fn (SaleItem $item): array => [
                'product_id' => (int) $item->product_id,
                'quantity' => (int) $item->quantity,
            ])
            ->sortBy('product_id')
            ->values()
            ->all();

        return $sale->payment_method === $validated['payment_method']
            && $existingItems === $requestedItems;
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
