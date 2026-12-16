<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveCategoryRequest;
use App\Models\Category;
use Illuminate\Http\JsonResponse;

class CategoryController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'message' => 'Categories retrieved successfully.',
            'data' => Category::query()->orderBy('id')->get(),
        ]);
    }

    public function store(SaveCategoryRequest $request): JsonResponse
    {
        $category = Category::create($request->validated());

        return response()->json([
            'message' => 'Category created successfully.',
            'data' => $category->refresh(),
        ], 201);
    }

    public function update(SaveCategoryRequest $request, Category $category): JsonResponse
    {
        $category->update($request->validated());

        return response()->json([
            'message' => 'Category updated successfully.',
            'data' => $category->refresh(),
        ]);
    }

    public function destroy(Category $category): JsonResponse
    {
        if ($category->products()->withTrashed()->exists()) {
            return response()->json([
                'message' => 'This category still has products assigned. Reassign the products before deleting the category.',
            ], 409);
        }

        $category->delete();

        return response()->json(['message' => 'Category deleted successfully.', 'data' => null]);
    }
}
