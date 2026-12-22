<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Orders;

/**
 * The till. Look a product up by what is on the shelf (barcode or SKU),
 * then ring up a sale. A sale is a pending order until the cashier says
 * how it was paid, so cash and terminal payments are always an explicit step.
 */
class PosController extends Controller
{
    /**
     * Find an active product by barcode, then SKU, exactly as typed or scanned
     */
    public function lookup()
    {
        if ($denied = $this->authorize('pos.sell', 'products.read')) {
            return $denied;
        }

        $code = trim((string) request()->get('code', false));

        if ($code === '') {
            return $this->invalid(['code' => 'Scan or type a code']);
        }

        $product = Product::where('status', 'active')
            ->where(fn ($query) => $query->where('barcode', $code)->orWhere('sku', $code))
            ->orderByRaw('barcode = ? desc', [$code])
            ->first();

        if (!$product) {
            return response()->json(['error' => "No product with the code $code"], 404);
        }

        return response()->json($product);
    }

    /**
     * Find products by name for the things on the shelf that carry no code,
     * like loose goods. SKUs and barcodes match here too.
     */
    public function search()
    {
        if ($denied = $this->authorize('pos.sell', 'products.read')) {
            return $denied;
        }

        $term = trim((string) request()->get('q', false));

        if (mb_strlen($term) < 2) {
            return response()->json([]);
        }

        $products = Product::where('status', 'active')
            ->where(fn ($query) => $query
                ->where('name', 'like', "%$term%")
                ->orWhere('sku', 'like', "%$term%")
                ->orWhere('barcode', 'like', "$term%"))
            ->orderBy('name')
            ->limit(8)
            ->get();

        return response()->json($products);
    }

    /**
     * Ring up a sale for a walk-in customer, or a named one. The order is
     * left pending: mark it paid with the method once the money is in hand.
     */
    public function sale()
    {
        if ($denied = $this->authorize('pos.sell')) {
            return $denied;
        }

        $lines = $this->listing(request()->get('items', false));
        $customer = (array) request()->get('customer', false);

        $order = Orders::place($customer, $lines, [
            'source' => 'pos',
            'walk_in' => true,
            'notes' => request()->get('notes', false),
        ]);

        if (!$order) {
            return $this->invalid(Orders::$errors);
        }

        return response()->json($order->load('items', 'customer')->append(['receipt_url']), 201);
    }
}
