<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Events;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\ShippingUpdate;
use Leaf\Shop\Services\Inventory;
use Leaf\Shop\Services\Orders;
use Leaf\Shop\Services\Payments;
use Leaf\Shop\Timeline;

class OrdersController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('orders.read')) {
            return $denied;
        }

        $status = request()->get('status');

        $orders = Order::with('customer')
            ->withCount('items')
            ->when($status, fn ($query) => $query->where('status', $status))
            ->latest()
            ->get();

        return response()->json($orders);
    }

    public function show($id)
    {
        if ($denied = $this->authorize('orders.read')) {
            return $denied;
        }

        $order = $this->find($id);

        return $order ? response()->json($order) : $this->notFound('Order');
    }

    /**
     * An order taken by hand: over the phone, in person, in a chat
     */
    public function store()
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $order = Orders::place(
            (array) request()->get('customer', false),
            $this->listing(request()->get('items', false)),
            [
                'address' => request()->get('address', false),
                'notes' => request()->get('notes', false),
                'delivery' => request()->get('delivery', false),
                'source' => 'admin',
            ]
        );

        if (!$order) {
            return $this->invalid(Orders::$errors);
        }

        return response()->json($this->find($order->id), 201);
    }

    /**
     * How a counter sale was paid, when the admin says so
     */
    protected function method(): ?string
    {
        $method = request()->get('method', false);

        return in_array($method, ['cash', 'terminal', 'transfer', 'other'], true) ? $method : null;
    }

    public function paid($id)
    {
        if ($denied = $this->authorize('orders.write', 'pos.sell')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        // the till can take payment for its own sales, and nothing else
        if ($order->source !== 'pos' && ($denied = $this->authorize('orders.write'))) {
            return $denied;
        }

        if ($order->status !== 'pending') {
            return $this->invalid(['status' => 'Only a pending order can be marked as paid']);
        }

        $tendered = request()->get('tendered', false);
        $tendered = is_numeric($tendered) ? (float) $tendered : null;

        if ($tendered !== null && $tendered < $order->total) {
            return $this->invalid(['tendered' => 'The cash handed over is less than the total']);
        }

        Orders::paid($order, request()->get('reference', false), $this->method(), $tendered);

        return response()->json($this->find($id));
    }

    /**
     * A link the customer can pay a pending order with: for orders taken by
     * hand, or a checkout that was never finished.
     */
    public function paymentLink($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        if ($order->status !== 'pending') {
            return $this->invalid(['status' => 'Only a pending order can be paid']);
        }

        if (!Payments::enabled()) {
            return $this->invalid(['payments' => 'Set up leafs/billing to take payments']);
        }

        return response()->json(['url' => Payments::link($order)]);
    }

    public function shipping($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        if (in_array($order->status, ['cancelled', 'failed'])) {
            return $this->invalid(['status' => "A {$order->status} order cannot get a delivery update"]);
        }

        // an update with no status means what it always has: the order is on its way
        $status = request()->get('status', false) ?: 'out_for_delivery';

        if (!isset(ShippingUpdate::STATUSES[$status])) {
            return $this->invalid(['status' => 'Choose one of: ' . implode(', ', array_keys(ShippingUpdate::STATUSES))]);
        }

        $date = request()->get('estimated_delivery_date', false);

        $update = $order->shippingUpdates()->create([
            'status' => $status,
            'message' => request()->get('message', false),
            'tracking_id' => request()->get('tracking_id', false),
            'carrier' => request()->get('carrier', false),
            'courier_name' => request()->get('courier_name', false),
            'courier_phone' => request()->get('courier_phone', false),
            'estimated_delivery_date' => $date ? tick($date)->format('YYYY-MM-DD HH:mm:ss') : null,
        ]);

        $order->update(['delivery_status' => $status]);

        Events::fire($status === 'delivered' ? 'order.delivered' : 'order.shipped', $order, $update);

        // a paid order that has arrived is done
        if ($status === 'delivered' && $order->status === 'paid') {
            Orders::complete($order);
        }

        return response()->json($this->find($id), 201);
    }

    public function complete($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        if (in_array($order->status, ['cancelled', 'failed'])) {
            return $this->invalid(['status' => "A {$order->status} order cannot be completed"]);
        }

        Orders::complete($order);

        return response()->json($this->find($id));
    }

    public function cancel($id)
    {
        if ($denied = $this->authorize('orders.write', 'pos.sell')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        // the till can void a counter sale that has not been paid, and nothing else
        $voidsOwnSale = $order->source === 'pos' && $order->status === 'pending';

        if (!$voidsOwnSale && ($denied = $this->authorize('orders.write'))) {
            return $denied;
        }

        if (!in_array($order->status, ['pending', 'paid'])) {
            return $this->invalid(['status' => "This order is already {$order->status}"]);
        }

        // cancelling a paid order means the money has to go back, which is its own
        // permission. Shoply does not refund it: staff do that with the provider.
        if ($order->status === 'paid' && ($denied = $this->authorize('refunds'))) {
            return $denied;
        }

        Orders::cancel($order);

        return response()->json($this->find($id));
    }

    /**
     * A note for other staff, kept on the order's timeline
     */
    public function comment($id)
    {
        if ($denied = $this->authorize('orders.write', 'pos.sell')) {
            return $denied;
        }

        $order = $this->find($id);

        if (!$order) {
            return $this->notFound('Order');
        }

        $body = trim((string) request()->get('body', false));

        if ($body === '') {
            return $this->invalid(['body' => 'Write a comment']);
        }

        if (mb_strlen($body) > 2000) {
            return $this->invalid(['body' => 'Keep the comment under 2000 characters']);
        }

        Timeline::comment($order, $body);

        return response()->json($this->find($id), 201);
    }

    protected function find($id): ?Order
    {
        // the admin may see the links that are behind the order's token
        $order = Order::with(['customer', 'items.product', 'shippingUpdates'])->find($id)?->append(['receipt_url', 'tracking_url']);

        if ($order) {
            // a relation, not an attribute, so saving the order never tries to store it
            $order->setRelation('timeline', collect(Timeline::for($order)));
            $order->customer?->loadCount('orders');
        }

        return $order;
    }
}
