<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\InventoryAdjustment;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Inventory;

/**
 * The stock ledger: every change to a product's stock, newest first
 */
class InventoryController extends Controller
{
    /**
     * All adjustments, filtered by product, activity, user and date
     */
    public function index()
    {
        if ($denied = $this->authorize('products.read', 'inventory.adjust')) {
            return $denied;
        }

        return response()->json($this->page(InventoryAdjustment::with('product:id,name,sku'), [
            'product_id' => request()->get('product_id', false),
            'activity' => request()->get('activity', false),
            'user' => request()->get('user', false),
            'from' => request()->get('from', false),
            'to' => request()->get('to', false),
        ]) + ['activities' => Inventory::ACTIVITIES]);
    }

    /**
     * One product's history
     */
    public function history($id)
    {
        if ($denied = $this->authorize('products.read', 'inventory.adjust')) {
            return $denied;
        }

        $product = Product::find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        return response()->json($this->page(InventoryAdjustment::query(), [
            'product_id' => $product->id,
            'activity' => request()->get('activity', false),
        ]) + ['activities' => Inventory::ACTIVITIES]);
    }

    /**
     * Add or remove stock by hand, with a reason
     */
    public function adjust($id)
    {
        if ($denied = $this->authorize('inventory.adjust')) {
            return $denied;
        }

        $product = Product::find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        $quantity = request()->get('quantity', false);
        $reason = trim((string) request()->get('reason', false));
        $errors = [];

        if (!is_numeric($quantity) || (int) $quantity != $quantity || (int) $quantity === 0) {
            $errors['quantity'] = 'Enter a whole number other than 0, like 5 or -2';
        }

        if ($reason === '') {
            $errors['reason'] = 'Say why the stock is changing';
        }

        if (!$product->track_stock) {
            $errors['product'] = 'This product does not track stock';
        }

        if (!$errors && (int) $product->stock + (int) $quantity < 0) {
            $errors['quantity'] = "Only {$product->stock} available, so you cannot remove " . abs((int) $quantity);
        }

        if ($errors) {
            return $this->invalid($errors);
        }

        $quantity = (int) $quantity;

        $row = Inventory::record(
            $product,
            $quantity > 0 ? 'manual_restock' : 'manual_correction',
            ['available' => $quantity],
            ['note' => $reason, 'floor' => true]
        );

        // someone sold some between the check above and the change
        if (!$row) {
            $product->refresh();

            return $this->invalid(['quantity' => "Only {$product->stock} available, so you cannot remove " . abs($quantity)]);
        }

        return response()->json(['adjustment' => $row, 'product' => $product], 201);
    }

    protected function page($query, array $filters): array
    {
        if ($filters['product_id']) {
            $query->where('product_id', $filters['product_id']);
        }

        if ($filters['activity'] && isset(Inventory::ACTIVITIES[$filters['activity']])) {
            $query->where('activity', $filters['activity']);
        }

        if (!empty($filters['user'])) {
            $query->where('created_by', 'like', '%' . $filters['user'] . '%');
        }

        if (!empty($filters['from'])) {
            $query->where('created_at', '>=', date('Y-m-d 00:00:00', strtotime($filters['from']) ?: 0));
        }

        if (!empty($filters['to'])) {
            $query->where('created_at', '<=', date('Y-m-d 23:59:59', strtotime($filters['to']) ?: 0));
        }

        $page = max(1, (int) request()->get('page', false));
        $per = 50;
        $total = (clone $query)->count();

        return [
            'adjustments' => $query->orderByDesc('id')->skip(($page - 1) * $per)->take($per)->get(),
            'total' => $total,
            'page' => $page,
            'per_page' => $per,
        ];
    }
}
