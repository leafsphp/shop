<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Order;

/**
 * Taking money for an order, through whichever provider the host app has
 * set up in leafs/billing (Stripe, Paystack). The package holds no keys.
 */
class Payments
{
    /**
     * Payments work once leafs/billing and a provider package
     * (leafs/stripe, leafs/paystack) are installed
     */
    public static function enabled(): bool
    {
        if (!function_exists('billing')) {
            return false;
        }

        $provider = static::provider();
        $driver = static::settings()['connections'][$provider]['driver'] ?? $provider;

        return class_exists('Leaf\\Billing\\' . ucfirst($driver));
    }

    /**
     * The provider to charge with: `payments.provider` in config/shop.php,
     * or the default from the billing config
     */
    public static function provider(): string
    {
        return Core::config('payments')['provider']
            ?? static::settings()['default']
            ?? 'stripe';
    }

    /**
     * The billing module for a provider
     */
    public static function gateway(?string $provider = null)
    {
        // Leaf MVC boots billing itself for the providers it knows
        if (!\Leaf\Config::getStatic('billing')) {
            billing(static::settings());
        }

        return billing($provider ?: static::provider());
    }

    protected static function settings(): array
    {
        if (\Leaf\Config::getStatic('billing')) {
            return \Leaf\Config::get('billing')->config() ?? [];
        }

        return (function_exists('MvcConfig') ? MvcConfig('billing') : null) ?? [];
    }

    /**
     * Open a checkout session for an order and return the page to pay on
     */
    public static function charge(Order $order): string
    {
        $provider = static::provider();
        $callback = Core::url('storefront/callback');

        $items = $order->items->map(fn ($item) => [
            'item' => $item->name,
            'quantity' => $item->quantity,
            'amount' => (int) round($item->amount * 100),
        ])->all();

        $session = static::gateway($provider)->charge([
            'amount' => (int) round($order->total * 100),
            'currency' => $order->currency,
            'description' => "Order #{$order->id}",
            'customer' => $order->customer?->email,
            'url' => $callback,
            'urls' => [
                'success' => "$callback?session_id={CHECKOUT_SESSION_ID}",
                'cancel' => "$callback?session_id={CHECKOUT_SESSION_ID}",
            ],
            'metadata' => [
                'order_id' => $order->id,
                'items' => $items,
            ],
        ]);

        $order->update([
            'payment_provider' => $provider,
            'payment_reference' => $session->id(),
        ]);

        return $session->url();
    }

    /**
     * A link that starts a fresh checkout for a pending order
     */
    public static function link(Order $order): string
    {
        // orders from before tokens existed get one the first time it is needed
        if (!$order->token) {
            $order->update(['token' => bin2hex(random_bytes(16))]);
        }

        return Core::url("storefront/pay/{$order->id}") . "?token={$order->token}";
    }

    /**
     * Ask the provider whether the order's checkout was paid, and record it
     */
    public static function confirm(Order $order): Order
    {
        if ($order->status !== 'pending' || !$order->payment_reference) {
            return $order;
        }

        $session = static::gateway($order->payment_provider)
            ->session($order->payment_reference);

        if ($session && $session->isSuccessful()) {
            Orders::paid($order);
        }

        return $order;
    }
}
