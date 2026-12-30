<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Events;
use Leaf\Shop\Models\Customer;
use Leaf\Shop\Models\DeliveryZone;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\Product;

/**
 * Placing an order. The admin and the storefront both come through here, so
 * prices, stock and totals are always worked out on the server.
 */
class Orders
{
    /** Why the last place() call failed */
    public static array $errors = [];

    /**
     * @param array $customer name, email, phone, address, city, country
     * @param array $lines [['product_id' => 1, 'quantity' => 2], ...]
     * @param array $details address, notes, source, status, delivery
     */
    public static function place(array $customer, array $lines, array $details = []): ?Order
    {
        static::$errors = [];

        $walkIn = !empty($details['walk_in']) && empty($customer['name']) && empty($customer['email']) && empty($customer['phone']);

        if (!$walkIn && empty($customer['name'])) {
            static::$errors['customer'] = 'A customer name is required';
        }

        if (!$walkIn && empty($customer['email']) && empty($customer['phone'])) {
            static::$errors['contact'] = 'An email or phone number is required';
        }

        // the same product on two lines is one line, so quantity prices count all of it
        $wanted = [];

        foreach ($lines as $line) {
            $id = (int) ($line['product_id'] ?? 0);
            $wanted[$id] = ($wanted[$id] ?? 0) + max(1, (int) ($line['quantity'] ?? 1));
        }

        $items = [];
        $subtotal = 0;

        foreach ($wanted as $id => $quantity) {
            $product = Product::where('status', 'active')->find($id);

            if (!$product) {
                static::$errors['items'] = 'One of the products is no longer available';

                continue;
            }

            if (!$product->hasStock($quantity)) {
                static::$errors['items'] = "Only {$product->stock} of {$product->name} left";

                continue;
            }

            $price = $product->priceFor($quantity);

            $items[] = [$product, $quantity, $price];
            $subtotal += $price * $quantity;
        }

        if (!$items && !isset(static::$errors['items'])) {
            static::$errors['items'] = 'Add at least one product';
        }

        $address = $details['address'] ?? ($customer['address'] ?? null);
        $delivery = static::delivery($details['delivery'] ?? null, $address);

        if (static::$errors) {
            return null;
        }

        $total = $subtotal + $delivery['fee'];

        // lowest id first, so two orders for the same products never wait on each other
        usort($items, fn ($a, $b) => $a[0]->id <=> $b[0]->id);

        try {
            $order = (new Order())->getConnection()->transaction(function () use ($customer, $items, $total, $details, $walkIn, $delivery, $address) {
                $source = $details['source'] ?? 'storefront';

                // stock comes first, and only while there is enough of it. The
                // check above can be out of date by now: another order may have
                // taken the last one. This is the check that counts.
                foreach ($items as [$product, $quantity]) {
                    if (!Inventory::take($product, $quantity, $source)) {
                        throw new OutOfStock($product, $quantity);
                    }
                }

                // only staff, in the admin or at the till, may change a customer's record
                $buyer = $walkIn
                    ? Customer::firstOrCreate(['name' => 'Walk-in customer', 'email' => null, 'phone' => null])
                    : static::customer($customer, in_array($source, ['admin', 'pos'], true));

                $order = Order::create([
                    'customer_id' => $buyer->id,
                    'total' => $total,
                    'currency' => Core::config('currency'),
                    'address' => $delivery['address'] ?? $address,
                    'notes' => $details['notes'] ?? null,
                    'source' => $source,
                    'payment_link_id' => $details['payment_link_id'] ?? null,
                    'status' => $details['status'] ?? 'pending',
                    'token' => bin2hex(random_bytes(16)),
                    'return_url' => $details['return_url'] ?? null,
                    'fulfilment' => $delivery['fulfilment'],
                    'delivery_fee' => $delivery['fee'],
                    'delivery_zone' => $delivery['zone'],
                ]);

                foreach ($items as [$product, $quantity, $price]) {
                    $order->items()->create([
                        'product_id' => $product->id,
                        'name' => $product->name,
                        'quantity' => $quantity,
                        'amount' => $price,
                    ]);

                    Inventory::reserved($product, $quantity, $order);
                }

                return $order;
            }, 3);
        } catch (OutOfStock $e) {
            // the transaction rolled back, so nothing was taken for this order
            $left = max(0, (int) $e->product->fresh()?->stock);

            static::$errors['items'] = "Only $left of {$e->product->name} left";

            return null;
        }

        Events::fire('order.created', $order);

        return $order;
    }

    /**
     * How the order reaches the customer, and what that costs. Nothing sent
     * means the order carries no delivery, as before.
     *
     * @param array|null $choice ['method' => 'delivery' or 'pickup', 'zone_id' => 1, 'address' => '...']
     */
    protected static function delivery($choice, ?string $address): array
    {
        $none = ['fulfilment' => null, 'fee' => 0.0, 'zone' => null, 'address' => $address];

        if (!is_array($choice) || empty($choice['method'])) {
            return $none;
        }

        if ($choice['method'] === 'pickup') {
            return ['fulfilment' => 'pickup'] + $none;
        }

        if ($choice['method'] !== 'delivery') {
            static::$errors['delivery'] = 'Choose delivery or pickup';

            return $none;
        }

        $address = trim((string) ($choice['address'] ?? $address));

        if ($address === '') {
            static::$errors['delivery'] = 'A delivery address is required';

            return $none;
        }

        $zone = null;

        // once the store has delivery areas, every delivery has to name one
        if (DeliveryZone::where('active', true)->exists()) {
            $zone = DeliveryZone::where('active', true)->find((int) ($choice['zone_id'] ?? 0));

            if (!$zone) {
                static::$errors['delivery'] = 'Choose a delivery area';

                return $none;
            }
        }

        return [
            'fulfilment' => 'delivery',
            'fee' => (float) ($zone->fee ?? 0),
            'zone' => $zone->name ?? null,
            'address' => $address,
        ];
    }

    /**
     * Change an order's status in one statement, and only while it is still
     * in one of the $from statuses. Returns false when it has already moved
     * on, so two requests for the same change (the payment callback and the
     * webhook, two clicks on Cancel) can never both act on it.
     */
    protected static function move(Order $order, array $from, array $changes): bool
    {
        $moved = $order->newQueryWithoutScopes()
            ->whereKey($order->getKey())
            ->whereIn('status', $from)
            ->update($changes) > 0;

        // the columns only. refresh() would also reload every relation on the
        // order, and the admin hangs its timeline there, which is not one the
        // database can load
        $fresh = $order->newQueryWithoutScopes()->find($order->getKey());

        if ($fresh) {
            $order->setRawAttributes($fresh->getAttributes(), true);
        }

        return $moved;
    }

    /**
     * Record a payment. Safe to call twice, and at the same moment: the
     * callback and the webhook can both report the same payment, and only
     * one of them records it.
     */
    public static function paid(Order $order, ?string $reference = null, ?string $method = null, ?float $tendered = null): Order
    {
        if ($order->status !== 'pending') {
            return $order;
        }

        $paid = static::move($order, ['pending'], [
            'status' => 'paid',
            'payment_reference' => $reference ?: $order->payment_reference,
            'payment_provider' => $method ?: $order->payment_provider,
            'tendered' => $tendered,
        ]);

        if (!$paid) {
            return $order;
        }

        PaymentLinks::settled($order);
        Invoices::settled($order);

        Events::fire('order.paid', $order);

        // nothing is left to do on a paid order the customer already has:
        // a counter sale, or a delivery that arrived before the money did
        if ($order->source === 'pos' || $order->delivery_status === 'delivered') {
            static::complete($order);
        }

        return $order;
    }

    /**
     * The customer has their goods: close the order and take its stock off hand.
     * Safe to call twice. Only an open order can be completed.
     */
    public static function complete(Order $order): Order
    {
        $completed = $order->getConnection()->transaction(function () use ($order) {
            if (!static::move($order, ['pending', 'paid'], ['status' => 'completed'])) {
                return false;
            }

            Inventory::fulfil($order);

            return true;
        }, 3);

        if ($completed) {
            Events::fire('order.completed', $order);
        }

        return $order;
    }

    /**
     * Cancel an order and put its tracked stock back on the shelf. Safe to
     * call twice: only an open order is cancelled, so stock that has already
     * gone back, or already left with the customer, is never returned again.
     */
    public static function cancel(Order $order, string $status = 'cancelled'): Order
    {
        $cancelled = $order->getConnection()->transaction(function () use ($order, $status) {
            if (!static::move($order, ['pending', 'paid'], ['status' => $status])) {
                return false;
            }

            Inventory::release($order);

            return true;
        }, 3);

        if ($cancelled) {
            Events::fire("order.$status", $order);
        }

        return $order;
    }

    /**
     * Reuse the customer with the same email or phone, or add a new one.
     *
     * Staff can correct the record they find. A shopper cannot: anyone can
     * type someone else's email at checkout, so a public order is filed under
     * the record it matches and never changes it. Where the order is going is
     * kept on the order itself.
     */
    public static function customer(array $data, bool $trusted = true): Customer
    {
        $fields = array_intersect_key($data, array_flip(['name', 'email', 'phone', 'address', 'city', 'country']));
        $fields = array_filter($fields, fn ($value) => $value !== null && $value !== '');

        $existing = null;

        if (!empty($fields['email'])) {
            $existing = Customer::where('email', $fields['email'])->first();
        } elseif (!empty($fields['phone'])) {
            $existing = Customer::where('phone', $fields['phone'])->first();
        }

        if ($existing) {
            if ($trusted) {
                $existing->update($fields);
            }

            return $existing;
        }

        return Customer::create($fields);
    }
}
