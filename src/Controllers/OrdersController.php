<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Events;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Services\Inventory;
use Leaf\Shop\Services\Orders;
use Leaf\Shop\Services\Payments;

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

        return response()->json(Orders::paid($order, request()->get('reference', false), $this->method()));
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

        $date = request()->get('estimated_delivery_date', false);

        $update = $order->shippingUpdates()->create([
            'message' => request()->get('message', false),
            'tracking_id' => request()->get('tracking_id', false),
            'carrier' => request()->get('carrier', false),
            'estimated_delivery_date' => $date ? tick($date)->format('YYYY-MM-DD HH:mm:ss') : null,
        ]);

        Events::fire('order.shipped', $order, $update);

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

        $wasOpen = $order->status !== 'completed';

        $order->update(['status' => 'completed']);

        if ($order->status === 'completed' && $wasOpen) {
            Inventory::fulfil($order);
        }

        Events::fire('order.completed', $order);

        return response()->json($order);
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

        if (in_array($order->status, ['completed', 'cancelled'])) {
            return $this->invalid(['status' => "This order is already {$order->status}"]);
        }

        // cancelling an order that was paid gives the money back
        if ($order->status === 'paid' && ($denied = $this->authorize('refunds'))) {
            return $denied;
        }

        Orders::cancel($order);

        return response()->json($this->find($id));
    }

    protected function find($id): ?Order
    {
        return Order::with(['customer', 'items.product', 'shippingUpdates'])->find($id);
    }
}
