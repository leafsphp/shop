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
     *
     * Pass `floor` in $meta to refuse a change that would take available
     * below zero. Nothing is written and null comes back.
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

        if (!static::move($product, $available, $committed, !empty($meta['floor']))) {
            return null;
        }

        return static::log($product, $activity, [$available, $committed, $onHand], $meta);
    }

    /**
     * Change the counts in one statement. The database does the sum, so two
     * sales landing at the same moment both count instead of one overwriting
     * the other.
     *
     * With $floor, a change that would take available below zero changes
     * nothing and returns false. The check and the change are one statement,
     * so two buyers can never both take the last one.
     */
    protected static function move(Product $product, int $available, int $committed, bool $floor = false): bool
    {
        $query = $product->newQueryWithoutScopes()->whereKey($product->getKey());
        $raw = fn (string $column, int $by) => $query->getQuery()->raw("$column + ($by)");

        $changes = [];

        if ($available !== 0) {
            $changes['stock'] = $raw('stock', $available);
        }

        if ($committed !== 0) {
            $changes['committed'] = $raw('committed', $committed);
        }

        if (!$changes) {
            return true;
        }

        if ($floor && $available < 0) {
            $query->where('stock', '>=', -$available);
        }

        return $query->update($changes) > 0;
    }

    /**
     * Write the ledger row for a change that has already been made
     *
     * @param array $change [available, committed, on hand]
     */
    protected static function log(Product $product, string $activity, array $change, array $meta = []): InventoryAdjustment
    {
        [$available, $committed, $onHand] = $change;

        $product->refresh();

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
     * Bring a store that was running before the ledger up to date.
     *
     * Older versions took stock off when an order was placed and kept no
     * count of what was committed. Orders that are still open hold that
     * stock, so it is counted as committed here. Without this, completing
     * or cancelling one of them would push committed below zero.
     *
     * Runs once: it does nothing after the ledger has its first row.
     * Returns how many products were updated.
     */
    public static function backfill(): int
    {
        if (InventoryAdjustment::count() > 0) {
            return 0;
        }

        $held = [];

        $open = Order::whereIn('status', ['pending', 'paid'])
            ->where(fn ($query) => $query->where('source', '!=', 'pos')->orWhereNull('source'))
            ->with('items')
            ->get();

        foreach ($open as $order) {
            foreach ($order->items as $item) {
                if ($item->product_id) {
                    $held[$item->product_id] = ($held[$item->product_id] ?? 0) + (int) $item->quantity;
                }
            }
        }

        $updated = 0;

        foreach (Product::where('track_stock', true)->get() as $product) {
            $committed = $held[$product->id] ?? 0;

            if ((int) $product->committed !== $committed) {
                $product->update(['committed' => $committed]);
                $updated++;
            }
        }

        return $updated;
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
     * Take the stock for a new order line off the shelf. Online orders are
     * committed until they are fulfilled; POS sales leave straight away.
     *
     * Returns false, and takes nothing, when there is not enough left.
     * The ledger row is written by reserved() once the order exists.
     */
    public static function take(Product $product, int $quantity, ?string $source = null): bool
    {
        if (!$product->track_stock) {
            return true;
        }

        return static::move($product, -$quantity, $source === 'pos' ? 0 : $quantity, true);
    }

    /**
     * Write the ledger row for stock that take() moved for an order
     */
    public static function reserved(Product $product, int $quantity, Order $order): void
    {
        if (!$product->track_stock) {
            return;
        }

        $meta = ['reference' => $order->id];

        if ($order->source === 'pos') {
            static::log($product, 'pos_sale', [-$quantity, 0, -$quantity], $meta + ['by' => 'POS']);

            return;
        }

        $meta['by'] = $order->source === 'storefront' ? 'Online Store' : null;

        static::log($product, 'order_created', [-$quantity, $quantity, 0], $meta);
    }

    /**
     * Stock for a new order line: take() and reserved() in one go.
     *
     * @throws OutOfStock when there is not enough left
     */
    public static function reserve(Product $product, int $quantity, Order $order): void
    {
        if (!static::take($product, $quantity, $order->source)) {
            throw new OutOfStock($product, $quantity);
        }

        static::reserved($product, $quantity, $order);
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
