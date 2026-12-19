<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sale;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => [
                'nullable',
                'date_format:Y-m-d',
                'after_or_equal:from_date',
            ],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
    }

    private function applyDateFilters($query, array $filters, string $column = 'created_at')
    {
        return $query
            ->when($filters['from_date'] ?? null, function ($q, $date) use ($column) {
                $q->whereDate($column, '>=', $date);
            })
            ->when($filters['to_date'] ?? null, function ($q, $date) use ($column) {
                $q->whereDate($column, '<=', $date);
            });
    }

    public function sales(Request $request): JsonResponse
    {
        $filters = $this->validateFilters($request);

        $query = Sale::query()
            ->whereRaw('UPPER(status) = ?', ['COMPLETED']);

        $this->applyDateFilters($query, $filters);

        $sales = $query->orderByDesc('created_at')
            ->paginate($filters['per_page'] ?? 15);

        return response()->json([
            'message' => 'Sales report retrieved successfully.',
            'data' => $sales->items(),
            'meta' => [
                'current_page' => $sales->currentPage(),
                'last_page' => $sales->lastPage(),
                'per_page' => $sales->perPage(),
                'total' => $sales->total(),
            ],
        ]);
    }

    public function inventory(Request $request): JsonResponse
    {
        $filters = $this->validateFilters($request);

        $query = StockMovement::query()->with('product');

        $this->applyDateFilters($query, $filters);

        $movements = $query->orderByDesc('created_at')
            ->paginate($filters['per_page'] ?? 15);

        return response()->json([
            'message' => 'Inventory report retrieved successfully.',
            'data' => $movements->items(),
            'meta' => [
                'current_page' => $movements->currentPage(),
                'last_page' => $movements->lastPage(),
                'per_page' => $movements->perPage(),
                'total' => $movements->total(),
            ],
        ]);
    }

    public function lowStock(Request $request): JsonResponse
    {
        $filters = $this->validateFilters($request);

        $query = Product::query()
            ->whereColumn('quantity', '<=', 'minimum_stock_level');

        $products = $query->orderBy('quantity')
            ->paginate($filters['per_page'] ?? 15);

        return response()->json([
            'message' => 'Low-stock report retrieved successfully.',
            'data' => $products->items(),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ]);
    }

    // Get best-selling products report
    public function bestSellingProducts(Request $request): JsonResponse
    {
        $filters = $this->validateFilters($request);

        $products = \App\Models\SaleItem::query()
            ->selectRaw('product_id, product_name, SUM(quantity) as total_quantity_sold, SUM(subtotal) as total_sales')
            ->whereHas('sale', function ($query) use ($filters) {
                $query->whereRaw('UPPER(status) = ?', ['COMPLETED'])
                    ->when($filters['from_date'] ?? null, function ($q, $date) {
                        $q->whereDate('created_at', '>=', $date);
                    })
                    ->when($filters['to_date'] ?? null, function ($q, $date) {
                        $q->whereDate('created_at', '<=', $date);
                    });
            })
            ->groupBy('product_id', 'product_name')
            ->orderByDesc('total_quantity_sold')
            ->paginate($filters['per_page'] ?? 15);

        return response()->json([
            'message' => 'Best-selling products retrieved successfully.',
            'data' => $products->items(),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ]);
    }
}
