<?php

use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json([
        'message' => 'Laravel API is connected.',
    ]);
});
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Auth\OwnerSetupController;


Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');


// Public route: only works while no Store Owner exists (checked in the controller).
Route::post('/setup/owner', [OwnerSetupController::class, 'store']);
