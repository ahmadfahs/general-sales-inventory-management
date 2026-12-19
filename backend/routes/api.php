<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
use App\Http\Controllers\Api\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Api\Auth\OwnerSetupController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\StockInController;
use App\Http\Controllers\StockOutController;
use App\Http\Controllers\StockMovementController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ReportController;

Route::get('/health', function () {
    return response()->json([
        'message' => 'Laravel API is connected.',
    ]);
});

// Available only before a Store Owner exists.
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);

Route::post('/login', [AuthenticatedSessionController::class, 'store'])
    ->middleware('throttle:5,1');

// Protected API endpoints.
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy']);

    // Sales
    Route::get('/sales', [SaleController::class, 'index'])
        ->name('sales.index');

    Route::get('/sales/{id}', [SaleController::class, 'show'])
        ->whereNumber('id')
        ->name('sales.show');

    Route::post('/sales', [SaleController::class, 'store'])
        ->name('sales.store');

    // Users
    Route::post('/users', [UserController::class, 'store']);

    // Categories
    Route::get('/categories', [CategoryController::class, 'index'])
        ->name('categories.index');

    Route::post('/categories', [CategoryController::class, 'store'])
        ->name('categories.store');

    Route::put('/categories/{category}', [CategoryController::class, 'update'])
        ->name('categories.update');

    Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])
        ->name('categories.destroy');

    // Products
    Route::get('/products', [ProductController::class, 'index'])
        ->name('products.index');

    Route::post('/products', [ProductController::class, 'store'])
        ->name('products.store');

    Route::put('/products/{product}', [ProductController::class, 'update'])
        ->name('products.update');

    Route::delete('/products/{product}', [ProductController::class, 'destroy'])
        ->name('products.destroy');

    // Product options for the inventory history filters (legacy path used by SCRUM-30).
    Route::get('/inventory/movement-products', [StockMovementController::class, 'products']);

    // Inventory movement history
    Route::get('/inventory/movements', [StockMovementController::class, 'index'])
        ->name('inventory.movements.index');

    // Products available for the movement-history filter
    Route::get('/inventory/movements/products', [StockMovementController::class, 'products'])
        ->name('inventory.movements.products');

    // Stock In
    Route::post('/stock-in', [StockInController::class, 'store'])
        ->name('stock-in.store');

    // Stock Out
    Route::post('/stock-out', [StockOutController::class, 'store'])
        ->name('stock-out.store');

    // Dashboard
    Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
    Route::get('/dashboard/recent-sales', [DashboardController::class, 'recentSales']);
    Route::get('/dashboard/low-stock', [DashboardController::class, 'lowStock']);

    Route::get('/dashboard/best-selling-products', [DashboardController::class, 'bestSellingProducts']);

    // Reports
    Route::get('/reports/sales', [ReportController::class, 'sales']);
    Route::get('/reports/inventory', [ReportController::class, 'inventory']);
    Route::get('/reports/low-stock', [ReportController::class, 'lowStock']);
    // Reports: Best-selling products report
    Route::get('/reports/best-selling-products', [ReportController::class, 'bestSellingProducts']);
});
