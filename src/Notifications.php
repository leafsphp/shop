<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\Message;
use Leaf\Shop\Models\Order;

/**
 * Customer and merchant emails for shop events. Hooked into Events::fire,
 * so it runs for sales made from the storefront, the admin, the till and
 * payment links alike. Sending never throws: a broken mail server must not
 * break the order that triggered it.
 *
 * config/shop.php:
 *
 *   'notifications' => [
 *       'enabled' => true,                      // default: on when leafs/mail is installed
 *       'admin' => 'orders@yourstore.com',      // also tell the store owner about paid orders
 *       'events' => ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'],
 *       'templates' => [                        // override any email: fn (Order $order, $extra) => [subject, html]
 *           'order.paid' => fn ($order) => ['Thanks!', '<p>...</p>'],
 *       ],
 *       'transport' => fn (array $mail) => ..., // send somewhere other than leafs/mail
 *   ],
 */
class Notifications
{
    /** What the last send attempt reported, for tests and debugging */
    public static array $errors = [];

    protected const EVENTS = ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'];

    public static function enabled(): bool
    {
        $config = Core::config('notifications') ?? [];

        if (array_key_exists('enabled', $config)) {
            return (bool) $config['enabled'];
        }

        return is_callable($config['transport'] ?? null) || class_exists('\Leaf\Mail');
    }

    /**
     * Is there any way to send an email at all? Unlike enabled(), this ignores
     * the switch for automatic order emails: the owner can still write by hand.
     */
    public static function available(): bool
    {
        return is_callable((Core::config('notifications') ?? [])['transport'] ?? null) || class_exists('\Leaf\Mail');
    }

    public static function dispatch(string $event, array $payload): void
    {
        try {
            $order = $payload[0] ?? null;

            if (!$order instanceof Order || !static::enabled()) {
                return;
            }

            $config = Core::config('notifications') ?? [];

            if (!in_array($event, $config['events'] ?? static::EVENTS, true)) {
                return;
            }

            $order->loadMissing('customer', 'items');
            $extra = $payload[1] ?? null;
            $customer = $order->customer;
            $context = ['event' => $event, 'order_id' => $order->id, 'customer_id' => $customer->id ?? null];

            // walk-in sales have no address to write to
            if ($customer && $customer->email) {
                [$subject, $html] = static::compose($event, $order, $extra);

                static::send($customer->email, $customer->name, $subject, $html, $context);
            }

            if ($event === 'order.paid' && !empty($config['admin'])) {
                $who = $customer && $customer->name ? $customer->name : 'a walk-in customer';

                static::send(
                    $config['admin'],
                    '',
                    "New paid order #{$order->id} from $who",
                    static::summary($order, "Order #{$order->id} was paid" . ($order->payment_provider ? " ({$order->payment_provider})" : '') . '.'),
                    ['customer_id' => null] + $context
                );
            }
        } catch (\Throwable $error) {
            static::$errors[] = $error->getMessage();
        }
    }

    /**
     * The subject and HTML body for an event
     */
    public static function compose(string $event, Order $order, $extra = null): array
    {
        $custom = Core::config('notifications')['templates'][$event] ?? null;

        if (is_callable($custom)) {
            return $custom($order, $extra);
        }

        $name = static::e(Core::config('name') ?? 'the store');
        $hello = $order->customer && $order->customer->name ? 'Hi ' . static::e(explode(' ', trim($order->customer->name))[0]) . ',' : 'Hello,';

        switch ($event) {
            case 'order.shipped':
                $lines = [];

                if ($extra && $extra->message) {
                    $lines[] = static::e($extra->message);
                }

                if ($extra && $extra->carrier) {
                    $lines[] = 'Carrier: ' . static::e($extra->carrier) . ($extra->tracking_id ? ', tracking ' . static::e($extra->tracking_id) : '');
                }

                if ($extra && $extra->estimated_delivery_date) {
                    $lines[] = 'Estimated delivery: ' . static::e((string) $extra->estimated_delivery_date);
                }

                if ($extra && $extra->courier_name) {
                    $lines[] = 'Rider: ' . static::e($extra->courier_name) . ($extra->courier_phone ? ', ' . static::e($extra->courier_phone) : '');
                }

                if ($order->fulfilment === 'delivery' && $order->tracking_url) {
                    $lines[] = '<a href="' . static::e($order->tracking_url) . '">Follow your delivery</a>';
                }

                [$subject, $intro] = match ($extra->status ?? 'out_for_delivery') {
                    'preparing' => ["We are preparing your order #{$order->id}", "$hello we are getting your order from $name ready."],
                    'ready_for_pickup' => ["Your order #{$order->id} is ready for pickup", "$hello your order from $name is ready. Come by when it suits you."],
                    'failed' => ["We could not deliver your order #{$order->id}", "$hello we tried to deliver your order from $name and could not. Reply to this email so we can arrange another time."],
                    default => ["Your order #{$order->id} is on its way", "$hello your order from $name is on its way."],
                };

                return [$subject, static::summary($order, $intro . ($lines ? '<br>' . implode('<br>', $lines) : ''))];

            case 'order.delivered':
                return [
                    "Your order #{$order->id} was delivered",
                    static::summary($order, "$hello your order from $name has been delivered. Thank you for shopping with us."),
                ];

            case 'order.cancelled':
                return [
                    "Your order #{$order->id} was cancelled",
                    static::summary($order, "$hello your order from $name was cancelled. Reply to this email if anything looks wrong."),
                ];

            default:
                return [
                    "Payment received for order #{$order->id}",
                    static::summary($order, "$hello thank you for your order from $name. We have your payment and will get it ready."),
                ];
        }
    }

    /**
     * Intro line plus the order lines and total
     */
    protected static function summary(Order $order, string $intro): string
    {
        $rows = '';

        foreach ($order->items as $item) {
            $rows .= '<tr><td>' . static::e($item->name ?: ($item->product->name ?? 'Item')) . ' x ' . (int) $item->quantity . '</td><td align="right">'
                . static::money($item->amount * $item->quantity, $order->currency) . '</td></tr>';
        }

        if ($order->delivery_fee > 0) {
            $rows .= '<tr><td>Delivery' . ($order->delivery_zone ? ' (' . static::e($order->delivery_zone) . ')' : '') . '</td><td align="right">'
                . static::money($order->delivery_fee, $order->currency) . '</td></tr>';
        }

        $total = static::money($order->total, $order->currency);

        return <<<HTML
            <div style="font-family:system-ui,sans-serif;max-width:32rem;margin:0 auto;color:#1c1c1a">
                <p>$intro</p>
                <table width="100%" cellpadding="6" style="border-collapse:collapse;border-top:1px solid #e5e5e0">
                    $rows
                    <tr><td><strong>Total</strong></td><td align="right"><strong>$total</strong></td></tr>
                </table>
            </div>
            HTML;
    }

    /**
     * Send one email, through the host's transport or leafs/mail, and keep a
     * record of it. Never throws: the result says whether it went out.
     *
     * @param array $context event, order_id, customer_id: kept with the message record
     */
    public static function send(string $to, string $toName, string $subject, string $html, array $context = []): bool
    {
        $mail = [
            'subject' => $subject,
            'body' => $html,
            'recipientEmail' => $to,
            'recipientName' => $toName ?: $to,
        ];

        $error = null;

        try {
            $transport = Core::config('notifications')['transport'] ?? null;

            if (is_callable($transport)) {
                if ($transport($mail) === false) {
                    $error = 'The mail transport reported a failure';
                }
            } elseif (!class_exists('\Leaf\Mail')) {
                $error = 'leafs/mail is not installed';
            } elseif (mailer($mail)->send() === false) {
                $error = "Could not send to $to: " . implode(' ', (array) mailer()->errors());
            }
        } catch (\Throwable $thrown) {
            $error = $thrown->getMessage();
        }

        if ($error !== null) {
            static::$errors[] = $error;
        }

        Message::log([
            'channel' => 'email',
            'recipient' => $to,
            'subject' => $subject,
            'body' => trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags(str_replace(['<br>', '</p>', '</td>'], ' ', $html)), ENT_QUOTES, 'UTF-8'))),
            'status' => $error === null ? 'sent' : 'failed',
            'error' => $error,
            'event' => $context['event'] ?? null,
            'order_id' => $context['order_id'] ?? null,
            'customer_id' => $context['customer_id'] ?? null,
        ]);

        return $error === null;
    }

    /**
     * Wrap plain text the owner typed in the same frame as the order emails
     */
    public static function plain(string $text): string
    {
        $body = nl2br(static::e(trim($text)));

        return '<div style="font-family:system-ui,sans-serif;max-width:32rem;margin:0 auto;color:#1c1c1a"><p>' . $body . '</p></div>';
    }

    protected static function money($amount, ?string $currency): string
    {
        return static::e(($currency ?: '') . ' ' . number_format((float) $amount, 2));
    }

    protected static function e($value): string
    {
        return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
    }
}
