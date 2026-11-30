<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
use App\Http\Controllers\Api\Auth\OwnerSetupController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\StockInController;


// Public health check
Route::get('/health', function () {
    return response()->json([
        'message' => 'Laravel API is connected.',
    ]);
});

// Public initial owner setup
// Only works while no Store Owner exists.
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);

// Protected API endpoints
Route::middleware('auth:sanctum')->group(function () {

    // Authenticated user
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // Category management
    Route::get('/categories', [CategoryController::class, 'index'])
        ->name('categories.index');

    Route::post('/categories', [CategoryController::class, 'store'])
        ->name('categories.store');

    Route::put('/categories/{category}', [CategoryController::class, 'update'])
        ->name('categories.update');

    // Product management
    Route::get('/products', [ProductController::class, 'index'])
        ->name('products.index');

    Route::post('/products', [ProductController::class, 'store'])
        ->name('products.store');

   
    // Stock In management
    Route::post('/stock-in', [StockInController::class, 'store'])
    ->name('stock-in.store');
});