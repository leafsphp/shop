<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\Message;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\ShippingUpdate;

/**
 * Text messages for shop events, and for anything else the host wants to
 * send. Shoply does not talk to an SMS company itself: the host gives it a
 * `driver`, a function that sends one message with whichever provider it
 * uses. Swap the driver and nothing else changes.
 *
 * config/shop.php:
 *
 *   'sms' => [
 *       'driver' => function (array $sms) {      // to, message, from, event, order
 *           // call your provider here; return false or throw if it fails
 *       },
 *       'from' => 'MyStore',                     // sender name, passed to the driver
 *       'admin' => '+233200000000',              // also text the owner about paid orders
 *       'events' => ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'],
 *       'templates' => [                         // override any text: fn (Order $order, $extra) => 'message'
 *           'order.paid' => fn ($order) => "Thanks! Order #{$order->id} is paid.",
 *       ],
 *   ],
 *
 * From your own code: Leaf\Shop\Sms::send('+233200000000', 'Your order is ready');
 */
class Sms
{
    /** What the last send attempts reported, for tests and debugging */
    public static array $errors = [];

    protected const EVENTS = ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'];

    public static function config(?string $key = null)
    {
        $config = (array) (Core::config('sms') ?? []);

        return $key ? ($config[$key] ?? null) : $config;
    }

    /**
     * Texts only go out once the host has set a driver
     */
    public static function enabled(): bool
    {
        return is_callable(static::config('driver'));
    }

    /**
     * Send one text. Never throws: the result says whether the driver took it.
     *
     * @param array $context event, order_id, customer_id: kept with the message record
     */
    public static function send(string $to, string $message, array $context = []): bool
    {
        $to = trim($to);
        $message = trim($message);
        $error = null;

        if (!static::enabled()) {
            $error = 'No SMS driver is set in config/shop.php';
        } elseif ($to === '' || $message === '') {
            $error = 'A phone number and a message are both needed';
        } else {
            try {
                $result = static::config('driver')([
                    'to' => $to,
                    'message' => $message,
                    'from' => static::config('from') ?? Core::config('name'),
                    'event' => $context['event'] ?? null,
                    'order' => $context['order'] ?? null,
                ]);

                if ($result === false) {
                    $error = 'The SMS driver reported a failure';
                }
            } catch (\Throwable $thrown) {
                $error = $thrown->getMessage();
            }
        }

        if ($error !== null) {
            static::$errors[] = $error;
        }

        Message::log([
            'channel' => 'sms',
            'recipient' => $to,
            'body' => $message,
            'status' => $error === null ? 'sent' : 'failed',
            'error' => $error,
            'event' => $context['event'] ?? null,
            'order_id' => $context['order_id'] ?? null,
            'customer_id' => $context['customer_id'] ?? null,
        ]);

        return $error === null;
    }

    /**
     * Called for every shop event. A broken SMS provider must not break the
     * order that triggered the text.
     */
    public static function dispatch(string $event, array $payload): void
    {
        try {
            $order = $payload[0] ?? null;

            if (!$order instanceof Order || !static::enabled()) {
                return;
            }

            if (!in_array($event, static::config('events') ?? static::EVENTS, true)) {
                return;
            }

            $order->loadMissing('customer');
            $extra = $payload[1] ?? null;
            $customer = $order->customer;
            $context = ['event' => $event, 'order' => $order, 'order_id' => $order->id, 'customer_id' => $customer->id ?? null];

            // walk-in sales have no number to text
            if ($customer && $customer->phone) {
                static::send($customer->phone, static::compose($event, $order, $extra), $context);
            }

            if ($event === 'order.paid' && static::config('admin')) {
                $who = $customer && $customer->name ? $customer->name : 'a walk-in customer';
                $total = static::money($order->total, $order->currency);

                static::send(static::config('admin'), "New paid order #{$order->id} from $who, $total.", ['customer_id' => null] + $context);
            }
        } catch (\Throwable $error) {
            static::$errors[] = $error->getMessage();
        }
    }

    /**
     * The text for an event. Short on purpose: one text, one fact.
     */
    public static function compose(string $event, Order $order, $extra = null): string
    {
        $custom = static::config('templates')[$event] ?? null;

        if (is_callable($custom)) {
            return (string) $custom($order, $extra);
        }

        $store = Core::config('name') ?? 'the store';
        $number = "#{$order->id}";

        switch ($event) {
            case 'order.shipped':
                $status = $extra->status ?? 'out_for_delivery';

                $text = match ($status) {
                    'preparing' => "$store: we are preparing your order $number.",
                    'ready_for_pickup' => "$store: your order $number is ready for pickup.",
                    'failed' => "$store: we could not deliver your order $number. We will be in touch.",
                    default => "$store: your order $number is on its way.",
                };

                if ($extra instanceof ShippingUpdate) {
                    if ($extra->courier_name) {
                        $text .= " Rider: {$extra->courier_name}" . ($extra->courier_phone ? " ({$extra->courier_phone})" : '') . '.';
                    }

                    if ($extra->message) {
                        $text .= ' ' . trim($extra->message);
                    }
                }

                return $text . ($order->fulfilment === 'delivery' && $order->tracking_url ? " Follow it: {$order->tracking_url}" : '');

            case 'order.delivered':
                return "$store: your order $number has been delivered. Thank you!";

            case 'order.cancelled':
                return "$store: your order $number was cancelled.";

            default:
                return "$store: we received your payment of " . static::money($order->total, $order->currency) . " for order $number. Thank you!";
        }
    }

    protected static function money($amount, ?string $currency): string
    {
        return trim(($currency ?: '') . ' ' . number_format((float) $amount, 2));
    }
}
