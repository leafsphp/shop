<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\DeliveryZone;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Orders;

/**
 * The public side: what the host app's own pages (or any client) call to
 * list products and place an order. No guard here.
 */
class StorefrontController
{
    public function __construct()
    {
        Core::cors();
    }

    /**
     * The answer to a browser asking whether another origin may post here
     */
    public function preflight()
    {
        return response()->noContent();
    }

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

    /**
     * Where the store delivers and what each area costs, for the checkout form
     */
    public function delivery()
    {
        return response()->json([
            'pickup' => true,
            'zones' => DeliveryZone::where('active', true)->orderBy('name')->get(['id', 'name', 'fee', 'note']),
        ]);
    }

    /**
     * A customer checking on their own order. The token from checkout is the
     * key: an order id alone shows nothing.
     */
    public function status($id)
    {
        $order = \Leaf\Shop\Models\Order::find($id);
        $token = (string) request()->get('token', false);

        if (!$order || !$order->token || !hash_equals($order->token, $token)) {
            return response()->json(['error' => 'Order not found'], 404);
        }

        return response()->json($this->present($order, ['items', 'shippingUpdates']));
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
                'delivery' => request()->get('delivery', false),
                'source' => 'storefront',
            ]
        );

        if (!$order) {
            return response()->json(['errors' => Orders::$errors], 422);
        }

        return response()->json(['token' => $order->token] + $this->present($order, ['items']), 201);
    }

    /**
     * What a shopper may see of an order: the order and the relations named
     * here, read fresh. The customer record is never part of it. Anyone can
     * place an order with someone else's email, and the record that email
     * matches holds a phone number, an address and the store's own notes.
     */
    protected function present(\Leaf\Shop\Models\Order $order, array $with): array
    {
        $data = \Leaf\Shop\Models\Order::with($with)->find($order->id)->toArray();

        // on an order staff took by hand, the note is theirs and not the customer's
        if (!in_array($order->source, ['storefront', 'payment_link'], true)) {
            unset($data['notes']);
        }

        return $data;
    }
}
