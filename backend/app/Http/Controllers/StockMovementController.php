<?php

namespace App\Http\Controllers;

use App\Http\Resources\StockMovementResource;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class StockMovementController extends Controller
{
    public function products(): JsonResponse
    {
        $productIds = StockMovement::query()
            ->select('product_id')
            ->distinct();
        $products = Product::withTrashed()
            ->whereIn('id', $productIds)
            ->orderBy('name')
            ->get(['id', 'name', 'sku']);

        return response()->json([
            'data' => $products,
        ]);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'product_id' => ['sometimes', 'nullable', 'integer', 'min:1', 'exists:products,id'],
            'type' => ['sometimes', 'nullable', 'string', 'in:stock_in,stock_out,sale,SALE,adjustment,return'],
            'from_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to_date' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from_date'],
        ]);

        $movements = StockMovement::query()
            ->with([
                'product' => fn ($query) => $query->withTrashed()
                    ->select('id', 'name', 'sku', 'deleted_at'),
                'user:id,name',
            ])
            ->when($filters['product_id'] ?? null, function ($query, $productId) {
                $query->where('product_id', $productId);
            })
            ->when($filters['type'] ?? null, function ($query, $type) {
                $query->where('type', strcasecmp($type, 'sale') === 0 ? 'SALE' : $type);
            })
            // Both selected dates include the entire calendar day.
            ->when($filters['from_date'] ?? null, function ($query, $date) {
                $query->whereDate('created_at', '>=', $date);
            })
            ->when($filters['to_date'] ?? null, function ($query, $date) {
                $query->whereDate('created_at', '<=', $date);
            })
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(25);

        return StockMovementResource::collection($movements)->additional([
            'message' => 'Stock movements retrieved successfully.',
        ]);
    }
}
