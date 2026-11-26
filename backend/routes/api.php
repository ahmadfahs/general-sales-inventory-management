<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
use App\Http\Controllers\Api\Auth\OwnerSetupController;

Route::get('/health', function () {
    return response()->json([
        'message' => 'Laravel API is connected.',
    ]);
});


Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');


// Public route: only works while no Store Owner exists (checked in the controller).
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);
