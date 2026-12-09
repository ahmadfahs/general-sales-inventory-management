<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Models\Product;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ProductController extends Controller
{
    /**
     * Return the active catalog in ID order, optionally filtered by a search term.
     */
    public function index(Request $request): JsonResponse
    {
        // Laravel normalizes blank input to null. Reject arrays and long terms
        // with the usual 422 response so invalid input cannot become a full-list request.
        $validated = $request->validate(['search' => ['sometimes', 'nullable', 'string', 'max:255']]);
        $search = Str::trim($validated['search'] ?? '');
        $products = Product::query()->orderBy('id');

        if ($search !== '') {
            // Escape user-supplied LIKE characters, including the escape character.
            // Only the outer wildcards implement substring matching.
            $pattern = '%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';

            // Group the OR clauses so the soft-delete scope applies to every match.
            // Fold both sides for ASCII case matching. SQLite folds only ASCII by
            // default, while MySQL's casing and accent rules depend on its collation.
            $products->where(function ($query) use ($pattern) {
                $query->whereRaw("LOWER(name) LIKE LOWER(?) ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(sku) LIKE LOWER(?) ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(barcode) LIKE LOWER(?) ESCAPE '!'", [$pattern]);
            });
        }

        return response()->json([
            'message' => 'Products retrieved successfully.',
            'data' => $products->get(),
        ]);
    }

    public function store(StoreProductRequest $request): JsonResponse
    {
        try {
            $product = Product::create($request->validated());
        } catch (UniqueConstraintViolationException $exception) {
            // A concurrent insert can claim an identifier after request validation.
            $request->validateUniqueIdentifiersAgain();

            throw $exception;
        }

        return response()->json([
            'message' => 'Product created successfully.',
            'data' => $product->refresh(),
        ], 201);
    }

    /** Update the current catalog record. Historical sale prices and stock movements live separately. */
    public function update(UpdateProductRequest $request, Product $product): JsonResponse
    {
        $attributes = $request->validated();

        try {
            $updated = $product->getConnection()->transaction(function () use ($product, $attributes): Product {
                // Recheck that the product is active under the lock. Inventory writes use
                // the same row, but only validated catalog fields are saved here.
                $current = $product->newQuery()->lockForUpdate()->findOrFail($product->getKey());
                $current->update($attributes);

                return $current;
            });
        } catch (UniqueConstraintViolationException $exception) {
            // Recheck after rollback so a newly claimed identifier returns a field error.
            $request->validateUniqueIdentifiersAgain();

            throw $exception;
        }

        return response()->json([
            'message' => 'Product updated successfully.',
            'data' => $updated,
        ]);
    }

    public function destroy(Product $product): JsonResponse
    {
        $product->delete();

        return response()->json(['message' => 'Product deleted successfully.', 'data' => null]);
    }
}
