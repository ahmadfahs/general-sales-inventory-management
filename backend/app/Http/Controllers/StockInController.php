<?php

namespace App\Http\Controllers;

use App\Http\Requests\StockInRequest;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Support\Facades\DB;

class StockInController extends Controller
{
    public function store(StockInRequest $request)
    {
        return DB::transaction(function () use ($request) {

            $product = Product::whereKey($request->product_id)
                ->lockForUpdate()
                ->firstOrFail();

            $before = $product->quantity;
            $received = $request->quantity;
            $after = $before + $received;

            // Update product quantity
            $product->quantity = $after;
            $product->save();

            // Save stock movement history
            $movement = StockMovement::create([
                'product_id' => $product->id,
                'user_id' => $request->user()->id,
                'type' => 'stock_in',
                'quantity' => $received,
                'quantity_before' => $before,
                'quantity_after' => $after,
            ]);

            return response()->json([
                'message' => 'Stock received successfully.',
                'product' => $product->name,
                'quantity_before' => $before,
                'quantity_received' => $received,
                'quantity_after' => $after,
                'movement_id' => $movement->id,
            ], 201);
        });
    }
}
