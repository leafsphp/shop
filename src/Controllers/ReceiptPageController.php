<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Order;

/**
 * A till receipt for any order, sized for an 80mm receipt printer and fine
 * on plain paper. It sits behind the order's token, like the invoice.
 * Add ?print=1 to open the print dialog straight away.
 */
class ReceiptPageController
{
    use PublicPage;

    protected const METHODS = ['cash' => 'Cash', 'terminal' => 'Card terminal', 'transfer' => 'Transfer', 'other' => 'Other', 'stripe' => 'Card', 'paystack' => 'Paystack'];

    public function show($token)
    {
        $order = Order::with(['items', 'customer'])->where('token', (string) $token)->first();

        if (!$order) {
            return response()->markup($this->wrap('Receipt', '<p>This receipt link is not valid.</p>'), 404);
        }

        $store = $this->e(Core::config('name'));
        $when = $order->created_at ? $order->created_at->format('j M Y, H:i') : '';
        $rows = '';

        foreach ($order->items as $item) {
            $rows .= '<tr><td>' . $this->e($item->name) . '<br><span class="muted">' . (int) $item->quantity . ' x '
                . $this->money($item->amount, null) . '</span></td><td class="n">'
                . $this->money($item->amount * $item->quantity, null) . '</td></tr>';
        }

        if ($order->delivery_fee > 0) {
            $rows .= '<tr><td>Delivery' . ($order->delivery_zone ? ' (' . $this->e($order->delivery_zone) . ')' : '') . '</td><td class="n">'
                . $this->money($order->delivery_fee, null) . '</td></tr>';
        }

        $total = $this->money($order->total, $order->currency);
        $paid = in_array($order->status, ['paid', 'completed'], true);
        $payment = '';

        if ($paid) {
            $method = static::METHODS[$order->payment_provider] ?? ($order->payment_provider ? ucfirst((string) $order->payment_provider) : 'Paid');
            $payment = '<tr><td>Paid by</td><td class="n">' . $this->e($method) . '</td></tr>';

            if ($order->tendered !== null && $order->tendered >= $order->total) {
                $payment .= '<tr><td>Cash given</td><td class="n">' . $this->money($order->tendered, null) . '</td></tr>'
                    . '<tr><td>Change</td><td class="n">' . $this->money($order->tendered - $order->total, null) . '</td></tr>';
            }
        } else {
            $payment = '<tr><td colspan="2"><strong>' . ($order->status === 'pending' ? 'Not paid yet' : $this->e(ucfirst($order->status))) . '</strong></td></tr>';
        }

        $customer = $order->customer && $order->customer->name !== 'Walk-in customer'
            ? '<p class="muted center">Customer: ' . $this->e($order->customer->name) . '</p>'
            : '';

        $print = request()->get('print', false) ? '<script>window.addEventListener("load", () => window.print());</script>' : '';

        $body = <<<HTML
            <h1 class="center">$store</h1>
            <p class="muted center">Receipt #{$order->id}<br>$when</p>
            $customer
            <table class="lines">$rows</table>
            <table class="totals">
                <tr class="total"><td>Total</td><td class="n">$total</td></tr>
                $payment
            </table>
            <p class="center thanks">Thank you!</p>
            <p class="actions noprint center"><button onclick="window.print()">Print receipt</button></p>
            $print
            HTML;

        $css = <<<CSS
            main { max-width: 21rem; padding: 1.5rem; }
            .center { text-align: center; }
            .lines { margin-top: 1rem; border-top: 1px dashed #b5b5ae; border-bottom: 1px dashed #b5b5ae; }
            .totals { margin-top: .25rem; }
            .total td { font-weight: 700; font-size: 1.0625rem; padding-top: .625rem; }
            .thanks { margin: 1rem 0 0; }
            @page { margin: 4mm; }
            @media print { body { font-size: 12px; } main { max-width: none; padding: 0; } .muted { color: #000; } }
            CSS;

        return response()->markup($this->wrap("Receipt #{$order->id}", $body, $css));
    }
}
