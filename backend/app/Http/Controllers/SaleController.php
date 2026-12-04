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
use Illuminate\Database\QueryException;

class SaleController extends Controller
{
    public function store(StoreSaleRequest $request): JsonResponse
    {
        $validated = $request->validated();

        // Check whether this request was already completed.
        $existingSale = Sale::where(
            'idempotency_key',
            $validated['idempotency_key']
        )->first();

        if ($existingSale) {
            return $this->saleResponse($existingSale);
        }

        try {
            $sale = DB::transaction(function () use ($validated, $request) {

                $saleItems = [];
                $totalAmount = 0;

                // Get product IDs and sort them to lock products consistently.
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

                // Validate stock and calculate prices using database values.
                foreach ($validated['items'] as $item) {
                    $product = $products->get($item['product_id']);

                    if (!$product) {
                        throw ValidationException::withMessages([
                            'items' => ['Product not found or inactive.']
                        ]);
                    }

                    $quantity = $item['quantity'];

                    if ($product->quantity < $quantity) {
                        throw ValidationException::withMessages([
                            'items' => [
                                "Not enough stock for {$product->name}."
                            ]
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

                // Create the sale.
                $sale = Sale::create([
                    'user_id' => $request->user()->id,
                    'sale_number' => $this->generateSaleNumber(),
                    'total_amount' => round($totalAmount, 2),
                    'payment_method' => $validated['payment_method'],
                    'status' => 'COMPLETED',
                    'idempotency_key' => $validated['idempotency_key'],
                ]);

                // Create sale items, deduct stock, and record movements.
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

        } catch (QueryException $exception) {

            // A simultaneous request may have created the sale first.
            $existingSale = Sale::where(
                'idempotency_key',
                $validated['idempotency_key']
            )->first();

            if ($existingSale) {
                return $this->saleResponse($existingSale);
            }

            // Do not hide unrelated database errors.
            throw $exception;
        }

        $sale->load('saleItems.product', 'user');

        return response()->json([
            'success' => true,
            'message' => 'Sale completed successfully.',
            'data' => [
                'sale_id' => $sale->id,
                'total_amount' => $sale->total_amount,
                'payment_method' => $sale->payment_method,
                'status' => $sale->status,
            ],
        ], 201);
    }

    private function saleResponse(Sale $sale): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Sale completed successfully.',
            'data' => [
                'sale_id' => $sale->id,
                'total_amount' => $sale->total_amount,
                'payment_method' => $sale->payment_method,
                'status' => $sale->status,
            ],
        ]);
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
