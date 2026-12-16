<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreSaleRequest;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SaleController extends Controller
{
    /**
     * Display paginated completed sales.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        // Sales history is store-wide for authenticated users, per the product policy.
        $sales = Sale::query()
            ->whereRaw('UPPER(status) = ?', ['COMPLETED'])
            ->with('saleItems')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($validated['per_page'] ?? 25, ['*'], 'page', $validated['page'] ?? 1);

        return response()->json([
            'message' => 'Sales retrieved successfully.',
            'data' => $sales->getCollection()
                ->map(fn (Sale $sale): array => $this->historySaleData($sale))
                ->values(),
            'meta' => [
                'current_page' => $sales->currentPage(),
                'last_page' => $sales->lastPage(),
                'per_page' => $sales->perPage(),
                'total' => $sales->total(),
            ],
        ]);
    }

    /**
     * Display one completed sale with its original item details.
     */
    public function show(int $id): JsonResponse
    {
        $sale = Sale::query()
            ->whereRaw('UPPER(status) = ?', ['COMPLETED'])
            ->with('saleItems')
            ->findOrFail($id);

        return response()->json([
            'message' => 'Sale retrieved successfully.',
            'data' => $this->historySaleData($sale),
        ]);
    }

    /**
     * Complete a sale and deduct stock atomically.
     */
    public function store(StoreSaleRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $existingSale = Sale::where('user_id', $request->user()->id)
            ->where('idempotency_key', $validated['idempotency_key'])
            ->first();

        if ($existingSale) {
            return $this->idempotencyResponse($existingSale, $validated);
        }

        try {
            $result = DB::transaction(function () use ($validated, $request) {

                // Catch a sale that committed after the initial lookup.
                $existingSale = Sale::where('user_id', $request->user()->id)
                    ->where('idempotency_key', $validated['idempotency_key'])
                    ->lockForUpdate()
                    ->first();

                if ($existingSale) {
                    return $this->idempotencyResponse($existingSale, $validated);
                }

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

                // Check again before stock validation.
                $existingSale = Sale::where('user_id', $request->user()->id)
                    ->where('idempotency_key', $validated['idempotency_key'])
                    ->lockForUpdate()
                    ->first();

                if ($existingSale) {
                    return $this->idempotencyResponse($existingSale, $validated);
                }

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
                            'items' => ["Not enough stock for {$product->name}."],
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
                        'product_name' => $product->name,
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

        } catch (UniqueConstraintViolationException $exception) {

            // A concurrent request may have inserted this user's key first.
            $existingSale = Sale::where('user_id', $request->user()->id)
                ->where('idempotency_key', $validated['idempotency_key'])
                ->first();

            if (!$existingSale) {
                throw $exception;
            }

            return $this->idempotencyResponse($existingSale, $validated);
        }

        if ($result instanceof JsonResponse) {
            return $result;
        }

        return $this->saleResponse($result, 201);
    }

    /**
     * Format the checkout response.
     */
    private function saleResponse(Sale $sale, int $status = 200): JsonResponse
    {
        $sale->loadMissing('saleItems');

        return response()->json([
            'message' => 'Sale completed successfully.',
            'data' => [
                'sale_number' => $sale->sale_number,
                'total_amount' => $sale->total_amount,
                'payment_method' => $sale->payment_method,
                'status' => $sale->status,

                'items' => $sale->saleItems->map(fn (SaleItem $item): array => [
                    'product_id' => (int) $item->product_id,
                    'product_name' => $item->product_name ?? '',
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'subtotal' => $item->subtotal,
                ])->values(),
            ],
        ], $status);
    }

    /** @return array<string, mixed> */
    private function historySaleData(Sale $sale): array
    {
        return [
            'id' => (int) $sale->id,
            'sale_number' => $sale->sale_number,
            'transaction_date' => $sale->created_at?->toISOString() ?? '',
            'total_amount' => $sale->total_amount,
            'payment_method' => $sale->payment_method,
            'status' => strtoupper($sale->status),
            'items' => $sale->saleItems->map(fn (SaleItem $item): array => [
                'product_id' => (int) $item->product_id,
                'product_name' => $item->product_name ?? '',
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'subtotal' => $item->subtotal,
            ])->values(),
        ];
    }

    /**
     * Check whether an idempotency retry matches the original checkout.
     */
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

    /**
     * Return an existing sale or an idempotency conflict.
     */
    private function idempotencyResponse(Sale $sale, array $validated): JsonResponse
    {
        if (!$this->matchesRequest($sale, $validated)) {
            return response()->json([
                'message' => 'This idempotency key has already been used for a different checkout.',
            ], 409);
        }

        return $this->saleResponse($sale);
    }

    /**
     * Generate a unique sale number.
     */
    private function generateSaleNumber(): string
    {
        do {
            $saleNumber = 'SALE-' . now()->format('Ymd') . '-'
                . strtoupper(Str::random(8));

        } while (Sale::where('sale_number', $saleNumber)->exists());

        return $saleNumber;
    }
}
