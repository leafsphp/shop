<?php

namespace Counter;

/**
 * A small event hub, so the host app can react to what happens in the store
 * (send an email when an order ships, text the customer, post to Slack)
 * without the package knowing about any of those services.
 *
 * Counter\Events::on('order.shipped', function ($order, $update) { ... });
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
    }
}
