<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Events;
use Leaf\Shop\Models\InventoryAdjustment;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Models\Staff;
use Leaf\Shop\Permissions;

/**
 * The stock ledger. Every change to a product's stock goes through here, so
 * the product and its history can never disagree.
 *
 * A product keeps `stock` (available to sell) and `committed` (held by open
 * orders). On hand is available plus committed. Unavailable is not tracked
 * yet and stays at 0 so the columns match what Shopify shows.
 */
class Inventory
{
    public const ACTIVITIES = [
        'order_created' => 'Order created',
        'order_fulfilled' => 'Order fulfilled',
        'order_cancelled' => 'Order cancelled or refunded',
        'manual_restock' => 'Manual restock',
        'manual_correction' => 'Manual correction',
        'csv_import' => 'CSV import',
        'pos_sale' => 'POS sale',
    ];

    /**
     * Move stock and write the ledger row. `available` and `committed` are
     * the changes; on hand follows from them unless `on_hand` is given.
     * Products that do not track stock are left alone.
     */
    public static function record(Product $product, string $activity, array $change, array $meta = []): ?InventoryAdjustment
    {
        if (!$product->track_stock) {
            return null;
        }

        $available = (int) ($change['available'] ?? 0);
        $committed = (int) ($change['committed'] ?? 0);
        $onHand = (int) ($change['on_hand'] ?? ($available + $committed));

        if ($available === 0 && $committed === 0 && $onHand === 0) {
            return null;
        }

        $product->stock = (int) $product->stock + $available;
        $product->committed = (int) $product->committed + $committed;
        $product->save();

        $actor = static::actor($meta['by'] ?? null);

        $row = InventoryAdjustment::create([
            'product_id' => $product->id,
            'activity' => $activity,
            'reference' => isset($meta['reference']) ? (string) $meta['reference'] : null,
            'note' => $meta['note'] ?? null,
            'user_id' => $actor['id'],
            'created_by' => $actor['name'],
            'unavailable' => 0,
            'unavailable_change' => 0,
            'committed' => (int) $product->committed,
            'committed_change' => $committed,
            'available' => (int) $product->stock,
            'available_change' => $available,
            'on_hand' => (int) $product->stock + (int) $product->committed,
            'on_hand_change' => $onHand,
        ]);

        Events::fire('inventory.adjusted', $row, $product);

        return $row;
    }

    /**
     * Move a product to a new available quantity (manual edits, imports)
     */
    public static function set(Product $product, int $quantity, string $activity = 'manual_correction', array $meta = []): ?InventoryAdjustment
    {
        $diff = $quantity - (int) $product->stock;

        if ($diff === 0) {
            return null;
        }

        return static::record($product, $activity, ['available' => $diff], $meta);
    }

    /**
     * Who gets the credit. A label ("Online Store", "POS", "Import") wins,
     * then the signed in staff member.
     */
    public static function actor(?string $label = null): array
    {
        if ($label !== null && $label !== '') {
            return ['id' => null, 'name' => $label];
        }

        try {
            $user = Permissions::user();
        } catch (\Throwable $e) {
            $user = null;
        }

        if ($user) {
            $staff = Staff::where('user_id', (string) $user['id'])->first();

            return ['id' => (string) $user['id'], 'name' => (string) ($staff?->name ?: $user['name'] ?? $user['email'] ?? $user['id'])];
        }

        return ['id' => null, 'name' => 'Online Store'];
    }

    /**
     * Stock for a new order line. Online orders are committed until they
     * are fulfilled; POS sales leave the shelf straight away.
     */
    public static function reserve(Product $product, int $quantity, Order $order): void
    {
        $meta = ['reference' => $order->id];

        if ($order->source === 'pos') {
            static::record($product, 'pos_sale', ['available' => -$quantity, 'on_hand' => -$quantity], $meta + ['by' => 'POS']);

            return;
        }

        $meta['by'] = $order->source === 'storefront' ? 'Online Store' : null;

        static::record($product, 'order_created', ['available' => -$quantity, 'committed' => $quantity], $meta);
    }

    /**
     * An order has gone out: committed stock leaves on hand
     */
    public static function fulfil(Order $order): void
    {
        if ($order->source === 'pos') {
            return;
        }

        foreach ($order->items()->with('product')->get() as $item) {
            if ($item->product) {
                static::record($item->product, 'order_fulfilled', ['committed' => -$item->quantity, 'on_hand' => -$item->quantity], ['reference' => $order->id]);
            }
        }
    }

    /**
     * An order is cancelled or refunded: stock goes back to available
     */
    public static function release(Order $order, bool $fulfilled = false): void
    {
        foreach ($order->items()->with('product')->get() as $item) {
            if (!$item->product) {
                continue;
            }

            if ($order->source === 'pos' || $fulfilled) {
                $change = ['available' => $item->quantity, 'on_hand' => $item->quantity];
            } else {
                $change = ['available' => $item->quantity, 'committed' => -$item->quantity];
            }

            static::record($item->product, 'order_cancelled', $change, ['reference' => $order->id]);
        }
    }
}
