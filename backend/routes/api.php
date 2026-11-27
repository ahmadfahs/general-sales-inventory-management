
<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Auth\OwnerSetupController;
use App\Http\Controllers\Api\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Api\EmployeeController;

// Initial Store Owner setup.
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);

// Login.
Route::post('/login', [AuthenticatedSessionController::class, 'store']);

// Protected routes.
Route::middleware('auth:sanctum')->group(function () {

    // Get authenticated user.
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // Logout.
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy']);

    // Create employee (Store Owner only).
    Route::post('/employees', [EmployeeController::class, 'store']);

});
