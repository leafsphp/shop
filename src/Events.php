<?php

namespace Leaf\Shop;

/**
 * A small event hub, so the host app can react to what happens in the shop
 * (send an email when an order ships, text the customer, post to Slack)
 * without the package knowing about any of those services.
 *
 * Leaf\Shop\Events::on('order.shipped', function ($order, $update) { ... });
 */
class Events
{
    protected static array $listeners = [];

    public static function on(string $event, callable $listener): void
    {
        static::$listeners[$event][] = $listener;
    }

    public static function fire(string $event, ...$payload): void
    {
        foreach (static::$listeners[$event] ?? [] as $listener) {
            $listener(...$payload);
        }

        Timeline::dispatch($event, $payload);
        Webhooks::dispatch($event, $payload);
        Notifications::dispatch($event, $payload);
        Sms::dispatch($event, $payload);
    }
}
