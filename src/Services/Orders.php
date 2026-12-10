<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Events;
use Leaf\Shop\Models\Customer;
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
     * @param array $details address, notes, source, status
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

        $items = [];
        $total = 0;

        foreach ($lines as $line) {
            $quantity = max(1, (int) ($line['quantity'] ?? 1));
            $product = Product::where('status', 'active')->find($line['product_id'] ?? 0);

            if (!$product) {
                static::$errors['items'] = 'One of the products is no longer available';

                continue;
            }

            if (!$product->hasStock($quantity)) {
                static::$errors['items'] = "Only {$product->stock} of {$product->name} left";

                continue;
            }

            $items[] = [$product, $quantity];
            $total += $product->price * $quantity;
        }

        if (!$items && !isset(static::$errors['items'])) {
            static::$errors['items'] = 'Add at least one product';
        }

        if (static::$errors) {
            return null;
        }

        $order = (new Order())->getConnection()->transaction(function () use ($customer, $items, $total, $details, $walkIn) {
            $buyer = $walkIn
                ? Customer::firstOrCreate(['name' => 'Walk-in customer', 'email' => null, 'phone' => null])
                : static::customer($customer);

            $order = Order::create([
                'customer_id' => $buyer->id,
                'total' => $total,
                'currency' => Core::config('currency'),
                'address' => $details['address'] ?? ($customer['address'] ?? null),
                'notes' => $details['notes'] ?? null,
                'source' => $details['source'] ?? 'storefront',
                'payment_link_id' => $details['payment_link_id'] ?? null,
                'status' => $details['status'] ?? 'pending',
                'token' => bin2hex(random_bytes(16)),
                'return_url' => $details['return_url'] ?? null,
            ]);

            foreach ($items as [$product, $quantity]) {
                $order->items()->create([
                    'product_id' => $product->id,
                    'name' => $product->name,
                    'quantity' => $quantity,
                    'amount' => $product->price,
                ]);

                if ($product->track_stock) {
                    $product->decrement('stock', $quantity);
                }
            }

            return $order;
        });

        Events::fire('order.created', $order);

        return $order;
    }

    /**
     * Record a payment. Safe to call twice: the callback and the webhook
     * can both report the same payment.
     */
    public static function paid(Order $order, ?string $reference = null, ?string $method = null): Order
    {
        if ($order->status !== 'pending') {
            return $order;
        }

        $order->update([
            'status' => 'paid',
            'payment_reference' => $reference ?: $order->payment_reference,
            'payment_provider' => $method ?: $order->payment_provider,
        ]);

        PaymentLinks::settled($order);
        Invoices::settled($order);

        Events::fire('order.paid', $order);

        return $order;
    }

    /**
     * Cancel an order and put its tracked stock back on the shelf
     */
    public static function cancel(Order $order, string $status = 'cancelled'): Order
    {
        foreach ($order->items()->with('product')->get() as $item) {
            if ($item->product && $item->product->track_stock) {
                $item->product->increment('stock', $item->quantity);
            }
        }

        $order->update(['status' => $status]);

        Events::fire("order.$status", $order);

        return $order;
    }

    /**
     * Reuse the customer with the same email or phone, or add a new one
     */
    public static function customer(array $data): Customer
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
            $existing->update($fields);

            return $existing;
        }

        return Customer::create($fields);
    }
}
