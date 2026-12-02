<?php

namespace App\Http\Controllers;

use App\Http\Resources\StockMovementResource;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class StockMovementController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1']]);

        $movements = StockMovement::query()
            ->with([
                'product' => fn ($query) => $query->withTrashed()->select('id', 'name', 'sku', 'deleted_at'),
                'user:id,name',
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(25);

        return StockMovementResource::collection($movements)->additional([
            'message' => 'Stock movements retrieved successfully.',
        ]);
    }
}
