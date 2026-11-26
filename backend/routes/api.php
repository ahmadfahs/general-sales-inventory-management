
<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Auth\OwnerSetupController;
use App\Http\Controllers\Api\UserController;

/*
|--------------------------------------------------------------------------
| Public Routes
|--------------------------------------------------------------------------
*/

// Initial Store Owner setup (available only before an Owner exists).
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);

/*
|--------------------------------------------------------------------------
| Authenticated Routes
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {

    // Testing only: verifies Sanctum session authentication.
    // Not used by the React frontend.
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // User Management: Owner-only employee account creation.
    // Authorization is handled by StoreEmployeeRequest.
    Route::post('/users', [UserController::class, 'store']);

});

