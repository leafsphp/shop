<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\Message;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\OrderEvent;
use Leaf\Shop\Models\ShippingUpdate;

/**
 * The history of an order: everything that happened to it, who did it, and
 * the comments staff leave for each other. Hooked into Events::fire, so the
 * history is written wherever an order changes: the admin, the till, the
 * storefront and payment webhooks.
 */
class Timeline
{
    /**
     * The staff member behind this request. Set by the admin controllers,
     * so a customer checking out is never named as staff.
     */
    protected static ?string $actor = null;

    public static function actor(?string $name): void
    {
        static::$actor = $name;
    }

    /**
     * Called by Events::fire. Never throws: a history that cannot be written
     * must not break the order it describes.
     */
    public static function dispatch(string $event, array $payload): void
    {
        $order = $payload[0] ?? null;

        if (!$order instanceof Order || !str_starts_with($event, 'order.')) {
            return;
        }

        $who = static::$actor;
        $detail = null;

        switch ($event) {
            case 'order.created':
                $message = match ($order->source) {
                    'admin' => ($who ?: 'Staff') . ' created this order',
                    'pos' => ($who ?: 'Staff') . ' rang up this sale at the point of sale',
                    'payment_link' => static::buyer($order) . ' placed this order from a payment link',
                    default => static::buyer($order) . ' placed this order on Online store',
                };
                break;

            case 'order.paid':
                $amount = trim(($order->currency ?: '') . ' ' . number_format((float) $order->total, 2));
                $message = $who ? "$who recorded a payment of $amount" : "A payment of $amount was received";
                $detail = implode("\n", array_filter([
                    $order->payment_provider ? 'Method: ' . ucfirst((string) $order->payment_provider) : null,
                    $order->payment_reference ? 'Reference: ' . $order->payment_reference : null,
                ])) ?: null;
                break;

            case 'order.completed':
                $message = $who ? "$who marked this order as fulfilled" : 'This order was fulfilled';
                break;

            case 'order.cancelled':
                $message = $who ? "$who canceled this order" : 'This order was canceled';
                break;

            case 'order.failed':
                $message = 'The payment for this order failed';
                break;

            case 'order.shipped':
            case 'order.delivered':
                $update = $payload[1] ?? null;
                $status = ShippingUpdate::STATUSES[$update->status ?? ''] ?? 'On its way';
                $message = $who ? "$who added a delivery update: $status" : "Delivery update: $status";
                $detail = $update ? static::describe($update) : null;
                break;

            default:
                return;
        }

        static::write($order->id, $event, $message, $detail, $who);
    }

    /**
     * A note staff leave on an order. Customers never see it.
     */
    public static function comment(Order $order, string $body): void
    {
        static::write($order->id, 'comment', $body, null, static::$actor);
    }

    /**
     * The whole history of an order, newest first
     */
    public static function for(Order $order): array
    {
        $rows = [];
        $recorded = [];

        try {
            foreach (OrderEvent::where('order_id', $order->id)->get() as $event) {
                $recorded[$event->type] = true;

                $rows[] = [
                    'key' => "event-{$event->id}",
                    'type' => $event->type,
                    'at' => static::stamp($event->created_at),
                    'seq' => $event->id,
                    'title' => $event->message,
                    'lines' => $event->detail ? explode("\n", $event->detail) : [],
                    'actor' => $event->actor,
                    'failed' => $event->type === 'order.failed',
                ];
            }
        } catch (\Throwable $error) {
            // the table is added by `php leaf shop:migrate`; until then the history is rebuilt below
        }

        // orders from before the history was kept still get their main moments
        if (!isset($recorded['order.created'])) {
            $rows[] = [
                'key' => 'created',
                'type' => 'order.created',
                'at' => static::stamp($order->created_at),
                'seq' => -1,
                'title' => 'This order was placed',
                'lines' => [],
                'actor' => null,
                'failed' => false,
            ];
        }

        if (!isset($recorded['order.shipped']) && !isset($recorded['order.delivered'])) {
            foreach ($order->shippingUpdates as $update) {
                $rows[] = [
                    'key' => "update-{$update->id}",
                    'type' => 'order.shipped',
                    'at' => static::stamp($update->created_at),
                    'seq' => $update->id,
                    'title' => 'Delivery update: ' . (ShippingUpdate::STATUSES[$update->status ?? ''] ?? 'On its way'),
                    'lines' => array_filter(explode("\n", (string) static::describe($update))),
                    'actor' => null,
                    'failed' => $update->status === 'failed',
                ];
            }
        }

        try {
            foreach (Message::where('order_id', $order->id)->get() as $message) {
                $kind = $message->channel === 'sms' ? 'Text' : 'Email';
                $failed = $message->status === 'failed';

                $rows[] = [
                    'key' => "message-{$message->id}",
                    'type' => 'message',
                    'at' => static::stamp($message->created_at),
                    'seq' => $message->id,
                    'title' => $failed ? "$kind to {$message->recipient} was not sent" : "$kind sent to {$message->recipient}",
                    'lines' => array_values(array_filter([$message->subject ?: $message->body, $failed ? $message->error : null])),
                    'actor' => null,
                    'failed' => $failed,
                ];
            }
        } catch (\Throwable $error) {
            // no message log yet
        }

        usort($rows, fn ($a, $b) => [strtotime($b['at']), $b['seq']] <=> [strtotime($a['at']), $a['seq']]);

        return array_map(function ($row) {
            unset($row['seq']);
            $row['lines'] = array_values($row['lines']);

            return $row;
        }, $rows);
    }

    /**
     * A time the browser reads in the viewer's own timezone
     */
    protected static function stamp($time): string
    {
        return $time instanceof \DateTimeInterface ? $time->format('Y-m-d\TH:i:s.u\Z') : (string) $time;
    }

    protected static function buyer(Order $order): string
    {
        return $order->customer->name ?? 'A customer';
    }

    protected static function describe($update): ?string
    {
        return implode("\n", array_filter([
            $update->message,
            $update->courier_name ? 'Courier: ' . trim($update->courier_name . ' ' . $update->courier_phone) : null,
            $update->tracking_id ? 'Tracking: ' . trim($update->carrier . ' ' . $update->tracking_id) : null,
        ])) ?: null;
    }

    protected static function write(int $order, string $type, string $message, ?string $detail, ?string $actor): void
    {
        try {
            OrderEvent::create([
                'order_id' => $order,
                'type' => $type,
                'message' => $message,
                'detail' => $detail,
                'actor' => $actor,
            ]);
        } catch (\Throwable $error) {
            // the table is added by `php leaf shop:migrate`; until then there is nowhere to write
        }
    }
}
