<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreProductRequest;
use App\Models\Product;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;

class ProductController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'message' => 'Products retrieved successfully.',
            'data' => Product::query()->orderBy('id')->get(),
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
}
