<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Services\Orders;
use Leaf\Shop\Services\Payments;

/**
 * Checkout for the storefront: place the order, send the customer to the
 * payment provider, and record the result when they come back.
 */
class CheckoutController
{
    public function __construct()
    {
        Core::cors();
    }

    /**
     * Place an order and open a payment page for it
     */
    public function start()
    {
        if (!Payments::enabled()) {
            return response()->json(['error' => 'Payments are not set up for this store'], 503);
        }

        $items = request()->get('items', false);

        $order = Orders::place(
            (array) request()->get('customer', false),
            is_array($items) ? $items : [],
            [
                'address' => request()->get('address', false),
                'notes' => request()->get('notes', false),
                'delivery' => request()->get('delivery', false),
                'return_url' => request()->get('return_url', false),
                'source' => 'storefront',
            ]
        );

        if (!$order) {
            return response()->json(['errors' => Orders::$errors], 422);
        }

        try {
            $url = Payments::charge($order);
        } catch (\Throwable $error) {
            // no payment page, no order: free the stock it was holding
            Orders::cancel($order, 'failed');

            $debug = filter_var(_env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);

            return response()->json([
                'error' => 'Could not start the payment. Please try again.',
            ] + ($debug ? ['detail' => $error->getMessage()] : []), 502);
        }

        return response()->json([
            'order' => $order->id,
            'token' => $order->token,
            'url' => $url,
        ], 201);
    }

    /**
     * A payment link: start a new checkout for an order that is still unpaid
     */
    public function pay($id)
    {
        $order = Order::with(['items', 'customer'])->find($id);
        $token = (string) request()->get('token', false);

        if (!$order || !$order->token || !hash_equals($order->token, $token) || !Payments::enabled()) {
            return response()->markup($this->page('This payment link is not valid.'), 404);
        }

        if ($order->status !== 'pending') {
            return $this->finish($order);
        }

        try {
            return response()->redirect(Payments::charge($order));
        } catch (\Throwable $error) {
            return response()->markup($this->page('Could not start the payment. Please try again.'), 502);
        }
    }

    /**
     * Where the provider sends the customer after the payment page
     */
    public function callback()
    {
        $reference = request()->get('session_id', false)
            ?? request()->get('reference', false)
            ?? request()->get('txref', false);

        $order = $reference ? Order::where('payment_reference', $reference)->first() : null;

        if (!$order) {
            return response()->markup($this->page('We could not find that payment.'), 404);
        }

        return $this->finish(Payments::confirm($order));
    }

    /**
     * The provider's own report of a payment. This is what records an order
     * as paid when the customer closes the tab before coming back.
     */
    public function webhook()
    {
        if (!Payments::enabled()) {
            return response()->json(['error' => 'Payments are not set up'], 503);
        }

        // Paystack sends `Paystack-Signature`, and the older
        // `X-Paystack-Signature` for as long as a secret key exists
        $fromPaystack = request()->headers('Paystack-Signature') || request()->headers('X-Paystack-Signature');
        $provider = $fromPaystack ? 'paystack' : 'stripe';
        $event = Payments::gateway($provider)->webhook();

        if ($event->is('checkout.session.completed') || $event->is('charge.success')) {
            $data = $event->data()['object'] ?? [];
            $reference = $provider === 'paystack' ? ($data['reference'] ?? null) : ($data['id'] ?? null);

            $order = Order::find($event->metadata()['order_id'] ?? 0)
                ?? ($reference ? Order::where('payment_reference', $reference)->first() : null);

            if ($order) {
                Payments::confirm($order);
            }
        }

        return response()->json(['received' => true]);
    }

    /**
     * Send the customer back to the host's page, or show a plain result
     */
    protected function finish(Order $order)
    {
        $paid = in_array($order->status, ['paid', 'completed']);

        if ($order->return_url) {
            $join = str_contains($order->return_url, '?') ? '&' : '?';

            return response()->redirect($order->return_url . $join . http_build_query([
                'order' => $order->id,
                'token' => $order->token,
                'status' => $order->status,
            ]));
        }

        return response()->markup($this->page(
            $paid
                ? "Thank you. Your payment for order #{$order->id} went through."
                : "Order #{$order->id} has not been paid yet."
        ));
    }

    protected function page(string $message): string
    {
        $name = htmlspecialchars(Core::config('name'), ENT_QUOTES, 'UTF-8');
        $message = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');

        return <<<HTML
        <!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>$name</title>
            <style>
                body { font: 16px/1.5 system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #f4f4f4; color: #1a1a1a; }
                main { background: #fff; padding: 2rem 2.5rem; border-radius: 16px; max-width: 26rem; text-align: center; box-shadow: 0 1px 2px rgb(0 0 0 / .08); }
                h1 { font-size: 1rem; margin: 0 0 .5rem; }
                p { margin: 0 0 1.25rem; }
                a { color: inherit; }
            </style>
        </head>
        <body>
            <main>
                <h1>$name</h1>
                <p>$message</p>
                <a href="/">Back to the store</a>
            </main>
        </body>
        </html>
        HTML;
    }
}
