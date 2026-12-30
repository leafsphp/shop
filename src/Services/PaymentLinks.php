<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Events;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\PaymentLink;

/**
 * Payment links: a shareable page for a fixed amount or a product. Paying
 * on it records an ordinary order, so stock, webhooks and the admin all
 * treat it like any other sale.
 */
class PaymentLinks
{
    /** Why the last checkout() call failed */
    public static array $errors = [];

    /**
     * Whether the link can take a payment right now
     */
    public static function open(PaymentLink $link): bool
    {
        return $link->status === 'active';
    }

    /**
     * Place the order for one payment on a link
     */
    public static function checkout(PaymentLink $link, array $customer): ?Order
    {
        static::$errors = [];

        if (!static::open($link)) {
            static::$errors['link'] = 'This payment link is no longer active';

            return null;
        }

        $details = [
            'source' => 'payment_link',
            'payment_link_id' => $link->id,
        ];

        if ($link->product_id) {
            $order = Orders::place($customer, [['product_id' => $link->product_id, 'quantity' => $link->quantity]], $details);

            static::$errors = Orders::$errors;

            return $order;
        }

        if (empty($customer['name'])) {
            static::$errors['customer'] = 'A customer name is required';
        }

        if (empty($customer['email']) && empty($customer['phone'])) {
            static::$errors['contact'] = 'An email or phone number is required';
        }

        if ($link->price() <= 0) {
            static::$errors['link'] = 'This payment link has no amount set';
        }

        if (static::$errors) {
            return null;
        }

        $order = (new Order())->getConnection()->transaction(function () use ($link, $customer, $details) {
            $order = Order::create([
                'customer_id' => Orders::customer($customer, false)->id,
                'total' => $link->price(),
                'currency' => $link->currency ?: Core::config('currency'),
                'source' => $details['source'],
                'status' => 'pending',
                'token' => bin2hex(random_bytes(16)),
                'payment_link_id' => $link->id,
            ]);

            $order->items()->create([
                'product_id' => null,
                'name' => $link->title,
                'quantity' => 1,
                'amount' => $link->price(),
            ]);

            return $order;
        });

        Events::fire('order.created', $order);

        return $order;
    }

    /**
     * A single-use link closes once its payment lands
     */
    public static function settled(Order $order): void
    {
        if (!$order->payment_link_id) {
            return;
        }

        $link = PaymentLink::find($order->payment_link_id);

        if ($link && $link->single_use && $link->status === 'active') {
            $link->update(['status' => 'paid']);
        }
    }
}
