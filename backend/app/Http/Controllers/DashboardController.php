<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Carbon\Carbon;

class DashboardController extends Controller
{
    private function getDateFilters(Request $request): array
    {
        return $request->validate([
            'from_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to_date' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
                'after_or_equal:from_date',
            ],
        ]);
    }

    private function completedSalesQuery(array $filters)
    {
        return Sale::query()
            ->whereRaw('UPPER(status) = ?', ['COMPLETED'])
            ->when($filters['from_date'] ?? null, function ($query, $date) {
                $query->whereDate('created_at', '>=', $date);
            })
            ->when($filters['to_date'] ?? null, function ($query, $date) {
                $query->whereDate('created_at', '<=', $date);
            });
    }

    
    public function summary(Request $request): JsonResponse
    {
        // Validate the selected date range
        $filters = $this->getDateFilters($request);

        // Get completed sales for the selected period
        $sales = $this->completedSalesQuery($filters);

        // Calculate gross sales and completed sales count
        $grossSales = (clone $sales)->sum('total_amount');
        $salesCount = (clone $sales)->count();

        // Count active products
        $activeProducts = Product::query()->count();

        // Count products at or below minimum stock
        $lowStockCount = Product::query()
            ->whereColumn('quantity', '<=', 'minimum_stock_level')
            ->count();

        // Group sales by payment method
        $paymentTotals = (clone $sales)
            ->selectRaw('UPPER(payment_method) as payment_method, SUM(total_amount) as total')
            ->groupBy('payment_method')
            ->get();

        // Prepare Cash, Card and Other totals
        $paymentMethods = [
            'cash' => 0,
            'card' => 0,
            'other' => 0,
        ];

        foreach ($paymentTotals as $payment) {
            $method = strtoupper($payment->payment_method);

            if ($method === 'CASH') {
                $paymentMethods['cash'] += (float) $payment->total;
            } elseif ($method === 'CARD') {
                $paymentMethods['card'] += (float) $payment->total;
            } else {
                $paymentMethods['other'] += (float) $payment->total;
            }
        }

        // Calculate previous-period comparison when both dates are provided
        $comparison = null;

        if (!empty($filters['from_date']) && !empty($filters['to_date'])) {
            $start = Carbon::parse($filters['from_date'])->startOfDay();
            $end = Carbon::parse($filters['to_date'])->endOfDay();

            // Previous period has the same duration
            $days = $start->diffInDays($end) + 1;

            $previousStart = $start->copy()->subDays($days);
            $previousEnd = $start->copy()->subDay()->endOfDay();

            $previousSales = Sale::query()
                ->whereRaw('UPPER(status) = ?', ['COMPLETED'])
                ->whereBetween('created_at', [$previousStart, $previousEnd]);

            $previousGrossSales = (float) (clone $previousSales)->sum('total_amount');

            $comparison = [
                'previous_period_gross_sales' => $previousGrossSales,
                'previous_period_sales_count' => (clone $previousSales)->count(),
                'gross_sales_change' => $previousGrossSales > 0
                    ? round((($grossSales - $previousGrossSales) / $previousGrossSales) * 100, 2)
                    : null,
            ];
        }

        // Get daily sales totals for the selected period
        $salesTrend = (clone $sales)
            ->selectRaw('DATE(created_at) as date, SUM(total_amount) as gross_sales')
            ->groupByRaw('DATE(created_at)')
            ->orderBy('date')
            ->get()
            ->map(function ($item) {
                return [
                    'date' => $item->date,
                    'gross_sales' => (float) $item->gross_sales,
                ];
            });



        return response()->json([
            'message' => 'Dashboard summary retrieved successfully.',
            'data' => [
                'gross_sales' => (float) $grossSales,
                'completed_sales_count' => $salesCount,
                'active_product_count' => $activeProducts,
                'low_stock_count' => $lowStockCount,
                'payment_methods' => $paymentMethods,
                'comparison' => $comparison,
                'sales_trend' => $salesTrend,
            ],
        ]);
    }


    public function recentSales(Request $request): JsonResponse
    {
        $filters = $this->getDateFilters($request);

        $perPage = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ])['per_page'] ?? 10;

        $sales = $this->completedSalesQuery($filters)
            ->with('saleItems')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        return response()->json([
            'message' => 'Recent sales retrieved successfully.',
            'data' => $sales->items(),
            'meta' => [
                'current_page' => $sales->currentPage(),
                'last_page' => $sales->lastPage(),
                'per_page' => $sales->perPage(),
                'total' => $sales->total(),
            ],
        ]);
    }

    public function lowStock(Request $request): JsonResponse
    {
        $perPage = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ])['per_page'] ?? 10;

        $products = Product::query()
            ->whereColumn('quantity', '<=', 'minimum_stock_level')
            ->orderBy('quantity')
            ->orderBy('name')
            ->paginate($perPage);

        return response()->json([
            'message' => 'Low-stock products retrieved successfully.',
            'data' => $products->items(),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ]);

    
    }

    public function bestSellingProducts(Request $request): JsonResponse
{
    $filters = $this->getDateFilters($request);

    $perPage = $request->validate([
        'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
    ])['per_page'] ?? 10;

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
        ->paginate($perPage);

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
