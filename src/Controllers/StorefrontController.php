<?php

namespace Shop\Controllers;

use Shop\Models\Product;
use Shop\Services\Orders;

/**
 * The public side: what the host app's own pages (or any client) call to
 * list products and place an order. No guard here.
 */
class StorefrontController
{
    public function products()
    {
        $category = request()->get('category', false);

        $products = Product::with('categories')
            ->where('status', 'active')
            ->when($category, fn ($query) => $query->whereHas(
                'categories',
                fn ($query) => $query->where('title', $category)
            ))
            ->latest()
            ->get();

        return response()->json($products);
    }

    public function product($id)
    {
        $product = Product::with('categories')->where('status', 'active')->find($id);

        return $product
            ? response()->json($product)
            : response()->json(['error' => 'Product not found'], 404);
    }

    public function order()
    {
        $items = request()->get('items', false);

        $order = Orders::place(
            (array) request()->get('customer', false),
            is_array($items) ? $items : [],
            [
                'address' => request()->get('address', false),
                'notes' => request()->get('notes', false),
                'source' => 'storefront',
            ]
        );

        if (!$order) {
            return response()->json(['errors' => Orders::$errors], 422);
        }

        return response()->json($order->load('items'), 201);
    }
}
