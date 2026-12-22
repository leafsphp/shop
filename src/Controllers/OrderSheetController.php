<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\OrderEvent;

/**
 * An order on paper for the people who pack it: what to pick, who it is for,
 * where it goes and whether money is still owed. One order to a page.
 * Staff only, since it carries the customer's details and staff comments.
 *
 * /shop/orders/print?ids=4,7     those orders
 * /shop/orders/print             every order still waiting to be fulfilled
 * Add &print=1 to open the print dialog straight away.
 */
class OrderSheetController extends Controller
{
    use PublicPage;

    protected const CHANNELS = ['admin' => 'Draft order', 'pos' => 'Point of sale', 'payment_link' => 'Payment link'];

    public function index()
    {
        $this->authorize('orders.read', 'pos.sell');

        $ids = array_filter(array_map('intval', explode(',', (string) request()->get('ids', false))));

        $orders = Order::with(['customer', 'items.product'])
            ->when($ids, fn ($query) => $query->whereIn('id', $ids))
            ->when(!$ids, fn ($query) => $query->whereIn('status', ['pending', 'paid']))
            ->orderBy('id')
            ->limit(100)
            ->get();

        if ($orders->isEmpty()) {
            $body = '<h1>No orders to print</h1><p class="muted">' . ($ids ? 'Those orders could not be found.' : 'Every order has been fulfilled.') . '</p>';

            return response()->markup($this->wrap('Orders', $body), $ids ? 404 : 200);
        }

        $comments = [];

        try {
            foreach (OrderEvent::whereIn('order_id', $orders->pluck('id'))->where('type', 'comment')->orderBy('id')->get() as $comment) {
                $comments[$comment->order_id][] = $comment;
            }
        } catch (\Throwable $error) {
            // no history table yet: the sheets print without comments
        }

        $sheets = '';

        foreach ($orders as $order) {
            $sheets .= $this->sheet($order, $comments[$order->id] ?? []);
        }

        $count = count($orders);
        $label = $count === 1 ? 'Print order' : "Print $count orders";
        $print = request()->get('print', false) ? '<script>window.addEventListener("load", () => window.print());</script>' : '';

        $body = <<<HTML
            <p class="noprint bar"><button onclick="window.print()">$label</button> <span class="muted">One order to a page.</span></p>
            $sheets
            $print
            HTML;

        $css = <<<CSS
            main { max-width: 50rem; background: none; box-shadow: none; padding: 0; }
            .bar { margin: 0 0 1rem; display: flex; gap: 1rem; align-items: center; }
            .sheet { background: #fff; border-radius: 1rem; padding: 2rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgb(0 0 0 / .08); break-after: page; }
            .sheet:last-of-type { break-after: auto; }
            .top { display: flex; justify-content: space-between; gap: 1.5rem; align-items: flex-start; }
            .top h1 { font-size: 1.75rem; margin: 0; }
            .flag { font-weight: 700; padding: .25rem .75rem; border: 2px solid #1c1c1a; border-radius: .5rem; white-space: nowrap; text-align: center; }
            .flag small { display: block; font-weight: 600; }
            .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin: 1.5rem 0; }
            h2 { font-size: .75rem; letter-spacing: .06em; text-transform: uppercase; margin: 0 0 .25rem; color: #6b6b66; }
            .cols p { margin: 0; white-space: pre-line; }
            .items { margin-top: .5rem; }
            .items th { text-align: left; font-size: .75rem; letter-spacing: .06em; text-transform: uppercase; color: #6b6b66; padding: .5rem .5rem .5rem 0; border-bottom: 2px solid #1c1c1a; }
            .items td { padding: .75rem .5rem .75rem 0; border-bottom: 1px solid #d9d9d3; }
            .box { width: 1.25rem; height: 1.25rem; border: 2px solid #1c1c1a; border-radius: .25rem; display: block; }
            .qty { font-size: 1.25rem; font-weight: 700; width: 3.5rem; }
            .code { font: .8125rem ui-monospace, Menlo, monospace; color: #6b6b66; }
            .sum { margin-top: .75rem; text-align: right; }
            .note { margin-top: 1.25rem; padding: .75rem 1rem; border: 1px solid #d9d9d3; border-radius: .5rem; }
            .note p { margin: 0 0 .25rem; white-space: pre-line; }
            .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; margin-top: 2.5rem; }
            .sign span { display: block; border-top: 1px solid #1c1c1a; padding-top: .25rem; font-size: .8125rem; color: #6b6b66; }
            @page { margin: 12mm; }
            @media print { .sheet { box-shadow: none; border-radius: 0; padding: 0; margin: 0; } h2, .items th, .code, .sign span, .muted { color: #000; } }
            CSS;

        return response()->markup($this->wrap($count === 1 ? "Order #{$orders[0]->id}" : 'Orders to fulfill', $body, $css));
    }

    protected function sheet(Order $order, array $comments): string
    {
        $store = $this->e(Core::config('name'));
        $when = $order->created_at ? $order->created_at->format('j M Y, H:i') : '';
        $channel = static::CHANNELS[$order->source] ?? 'Online store';
        $units = 0;
        $rows = '';

        foreach ($order->items as $item) {
            $units += (int) $item->quantity;
            $code = trim(($item->product->sku ?? '') . ' ' . ($item->product->barcode ?? ''));

            $rows .= '<tr><td><span class="box"></span></td><td class="qty">' . (int) $item->quantity . '</td><td>' . $this->e($item->name)
                . ($code !== '' ? '<br><span class="code">' . $this->e($code) . '</span>' : '') . '</td></tr>';
        }

        $total = $this->money($order->total, $order->currency);

        $flag = match (true) {
            in_array($order->status, ['paid', 'completed'], true) => 'PAID',
            $order->status === 'pending' => "NOT PAID<small>Collect $total</small>",
            default => $this->e(strtoupper((string) $order->status)),
        };

        if ($order->fulfilment === 'pickup') {
            $method = 'Pickup in store';
            $where = 'The customer collects this order.';
        } elseif ($order->fulfilment === 'delivery') {
            $method = 'Delivery' . ($order->delivery_zone ? ', ' . $this->e($order->delivery_zone) : '');
            $where = $this->e($order->address ?: 'No address given');
        } else {
            $method = $order->source === 'pos' ? 'Point of sale' : 'Not set';
            $where = $this->e($order->address ?: '');
        }

        $customer = $order->customer;
        $who = $customer
            ? $this->e($customer->name) . ($customer->phone ? "\n" . $this->e($customer->phone) : '') . ($customer->email ? "\n" . $this->e($customer->email) : '')
            : 'No customer';

        $notes = $order->notes ? '<div class="note"><h2>Note from the customer</h2><p>' . $this->e($order->notes) . '</p></div>' : '';

        if ($comments) {
            $lines = '';

            foreach ($comments as $comment) {
                $lines .= '<p>' . $this->e($comment->message) . ($comment->actor ? ' <span class="muted">' . $this->e($comment->actor) . '</span>' : '') . '</p>';
            }

            $notes .= '<div class="note"><h2>Staff comments</h2>' . $lines . '</div>';
        }

        $itemsLabel = $units === 1 ? '1 item' : "$units items";
        $whereBlock = $where !== '' ? "\n$where" : '';

        return <<<HTML
            <section class="sheet">
                <div class="top">
                    <div>
                        <h1>Order #{$order->id}</h1>
                        <p class="muted" style="margin:.25rem 0 0">$store · $when · $channel</p>
                    </div>
                    <p class="flag" style="margin:0">$flag</p>
                </div>
                <div class="cols">
                    <div><h2>Customer</h2><p>$who</p></div>
                    <div><h2>How it gets there</h2><p>$method$whereBlock</p></div>
                </div>
                <table class="items">
                    <tr><th style="width:2.25rem">Done</th><th>Qty</th><th>Item</th></tr>
                    $rows
                </table>
                <p class="sum"><strong>$itemsLabel</strong> · Total $total</p>
                $notes
                <div class="sign"><span>Packed by</span><span>Checked by</span></div>
            </section>
            HTML;
    }
}
