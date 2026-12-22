<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\ShippingUpdate;

/**
 * The page a customer follows an order on: where it is now, and every
 * delivery update so far. The link is the order's token, so it can be sent
 * by text or email without a login.
 */
class TrackPageController
{
    use PublicPage;

    public function show($token)
    {
        $order = Order::with(['items', 'shippingUpdates'])->where('token', (string) $token)->first();

        if (!$order) {
            return response()->markup($this->wrap('Order', '<p>This tracking link is not valid.</p>'), 404);
        }

        $store = $this->e(Core::config('name'));
        [$headline, $tone] = $this->headline($order);
        $updates = '';

        foreach ($order->shippingUpdates->sortByDesc('id') as $update) {
            $label = $this->e(ShippingUpdate::STATUSES[$update->status] ?? 'Update');
            $when = $update->created_at ? $update->created_at->format('j M, H:i') : '';
            $details = [];

            if ($update->message) {
                $details[] = nl2br($this->e($update->message));
            }

            if ($update->courier_name) {
                $phone = $update->courier_phone
                    ? ', <a href="tel:' . $this->e(preg_replace('/[^0-9+]/', '', (string) $update->courier_phone)) . '">' . $this->e($update->courier_phone) . '</a>'
                    : '';
                $details[] = 'Rider: ' . $this->e($update->courier_name) . $phone;
            }

            if ($update->carrier) {
                $details[] = 'Carrier: ' . $this->e($update->carrier) . ($update->tracking_id ? ', tracking ' . $this->e($update->tracking_id) : '');
            }

            if ($update->estimated_delivery_date) {
                $details[] = 'Expected ' . date('j M Y', strtotime((string) $update->estimated_delivery_date));
            }

            $updates .= '<li><p class="when"><strong>' . $label . '</strong> <span class="muted">' . $this->e($when) . '</span></p>'
                . ($details ? '<p>' . implode('<br>', $details) . '</p>' : '') . '</li>';
        }

        $updates = $updates
            ? "<h2>Updates</h2><ol class=\"updates\">$updates</ol>"
            : '<p class="muted">No delivery updates yet. This page changes as soon as there is one.</p>';

        $rows = '';

        foreach ($order->items as $item) {
            $rows .= '<tr><td>' . $this->e($item->name) . ' x ' . (int) $item->quantity . '</td><td class="n">'
                . $this->money($item->amount * $item->quantity, $order->currency) . '</td></tr>';
        }

        if ($order->delivery_fee > 0) {
            $rows .= '<tr><td>Delivery' . ($order->delivery_zone ? ' (' . $this->e($order->delivery_zone) . ')' : '') . '</td><td class="n">'
                . $this->money($order->delivery_fee, $order->currency) . '</td></tr>';
        }

        $total = $this->money($order->total, $order->currency);
        $where = '';

        if ($order->fulfilment === 'delivery' && $order->address) {
            $label = $order->delivery_status === 'delivered' ? 'Delivered to' : 'Delivering to';
            $where = '<p><span class="muted">' . $label . '</span><br>' . nl2br($this->e($order->address)) . '</p>';
        } elseif ($order->fulfilment === 'pickup') {
            $where = '<p class="muted">You are collecting this order from the store.</p>';
        }

        $body = <<<HTML
            <p class="muted">$store</p>
            <h1>Order #{$order->id}</h1>
            <p class="state $tone">$headline</p>
            $where
            $updates
            <h2>What you ordered</h2>
            <table>$rows<tr class="total"><td>Total</td><td class="n">$total</td></tr></table>
            HTML;

        $css = <<<CSS
            h2 { font-size: 1rem; margin: 1.75rem 0 .5rem; }
            .state { display: inline-block; margin: .5rem 0 1rem; padding: .375rem .875rem; border-radius: .625rem; font-weight: 600; }
            .good { background: #d9f7c4; color: #0d4f1a; }
            .busy { background: #ffe8c7; color: #8a4b00; }
            .bad { background: #ffd9d4; color: #8a1c10; }
            .updates { list-style: none; margin: 0; padding: 0; }
            .updates li { padding: .75rem 0 .75rem 1rem; border-left: 2px solid #e5e5e0; }
            .updates li:first-child { border-left-color: #1c1c1a; }
            .updates p { margin: 0; }
            .total td { font-weight: 700; border-top: 1px solid #e5e5e0; padding-top: .625rem; }
            CSS;

        return response()->markup($this->wrap("Order #{$order->id}", $body, $css));
    }

    /**
     * One line that says where the order is, and how to colour it
     */
    protected function headline(Order $order): array
    {
        if ($order->status === 'cancelled' || $order->status === 'failed') {
            return ['This order was cancelled', 'bad'];
        }

        return match ($order->delivery_status) {
            'delivered' => ['Delivered', 'good'],
            'out_for_delivery' => ['On its way to you', 'busy'],
            'ready_for_pickup' => ['Ready for pickup', 'good'],
            'preparing' => ['Being prepared', 'busy'],
            'failed' => ['We could not deliver this. We will be in touch', 'bad'],
            default => match ($order->status) {
                'completed' => ['Completed', 'good'],
                'paid' => ['Paid. We are getting it ready', 'busy'],
                default => ['Waiting for payment', 'busy'],
            },
        };
    }
}
