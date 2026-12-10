<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\PaymentLink;
use Leaf\Shop\Services\PaymentLinks;
use Leaf\Shop\Services\Payments;

/**
 * The public side of a payment link: the page a customer opens, and the
 * call that turns their details into an order and a payment page.
 */
class LinkPayController
{
    public function show($token)
    {
        $link = PaymentLink::with('product')->where('token', $token)->first();

        if (!$link) {
            return response()->markup($this->page('Payment link', '<p>This payment link is not valid.</p>'), 404);
        }

        if (!PaymentLinks::open($link)) {
            return response()->markup($this->page($link->title, '<p>This payment link is no longer active.</p>'), 410);
        }

        $name = $this->e(Core::config('name'));
        $title = $this->e($link->title);
        $description = $link->description ? '<p class="muted">' . nl2br($this->e($link->description)) . '</p>' : '';
        $currency = $link->currency ?: Core::config('currency');
        $amount = $this->e($currency . ' ' . number_format($link->price(), 2));
        $quantity = $link->product_id && $link->quantity > 1 ? ' <span class="muted">(x' . (int) $link->quantity . ')</span>' : '';
        $endpoint = $this->e(Core::url('storefront/links/pay'));
        $payments = Payments::enabled();
        $notice = $payments ? '' : '<p class="error">Online payment is not set up on this store yet.</p>';
        $disabled = $payments ? '' : ' disabled';
        $tokenJs = json_encode($link->token);
        $endpointJs = json_encode(Core::url('storefront/links/pay'));

        $form = <<<HTML
            <p class="amount">$amount$quantity</p>
            $description
            $notice
            <form id="pay">
                <label>Your name<input name="name" autocomplete="name" required></label>
                <label>Email<input name="email" type="email" autocomplete="email" required></label>
                <p class="error" id="error" role="alert" hidden></p>
                <button type="submit"$disabled>Pay $amount</button>
            </form>
            <script>
                document.getElementById('pay').addEventListener('submit', async (event) => {
                    event.preventDefault();
                    const button = event.target.querySelector('button');
                    const error = document.getElementById('error');
                    const body = Object.fromEntries(new FormData(event.target));
                    body.token = $tokenJs;
                    error.hidden = true;
                    button.disabled = true;
                    try {
                        const response = await fetch($endpointJs, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                            body: JSON.stringify(body),
                        });
                        const data = await response.json().catch(() => ({}));
                        if (response.ok && data.url) { window.location = data.url; return; }
                        error.textContent = data.error || Object.values(data.errors || {})[0] || 'Something went wrong. Please try again.';
                    } catch (e) {
                        error.textContent = 'Could not reach the store. Please try again.';
                    }
                    error.hidden = false;
                    button.disabled = false;
                });
            </script>
            HTML;

        return response()->markup($this->page($title, $form, $name));
    }

    /**
     * Place the order for a payment on a link and open the provider's payment page
     */
    public function pay()
    {
        $input = request()->get(['token', 'name', 'email', 'phone'], false);
        $link = PaymentLink::where('token', $input['token'] ?? '')->first();

        if (!$link) {
            return response()->json(['error' => 'This payment link is not valid.'], 404);
        }

        if (!Payments::enabled()) {
            return response()->json(['error' => 'Online payment is not set up on this store yet.'], 503);
        }

        $order = PaymentLinks::checkout($link, [
            'name' => trim((string) ($input['name'] ?? '')),
            'email' => trim((string) ($input['email'] ?? '')),
            'phone' => trim((string) ($input['phone'] ?? '')),
        ]);

        if (!$order) {
            return response()->json(['errors' => PaymentLinks::$errors], 422);
        }

        try {
            $url = Payments::charge($order);
        } catch (\Throwable $error) {
            \Leaf\Shop\Services\Orders::cancel($order, 'failed');

            $debug = filter_var(_env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);

            return response()->json([
                'error' => 'Could not start the payment. Please try again.',
            ] + ($debug ? ['detail' => $error->getMessage()] : []), 502);
        }

        return response()->json(['order' => $order->id, 'url' => $url], 201);
    }

    protected function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
    }

    protected function page(string $title, string $body, ?string $store = null): string
    {
        $store = $store ? "<p class=\"store\">$store</p>" : '';

        return <<<HTML
            <!doctype html>
            <html lang="en">
            <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="robots" content="noindex">
                <title>$title</title>
                <style>
                    * { box-sizing: border-box; }
                    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; font: 16px/1.5 system-ui, sans-serif; background: #f6f6f4; color: #1c1c1a; }
                    main { width: 100%; max-width: 24rem; background: #fff; border-radius: 1rem; padding: 2rem; box-shadow: 0 1px 3px rgb(0 0 0 / .08); }
                    h1 { font-size: 1.25rem; margin: 0 0 .5rem; text-wrap: balance; }
                    .store, .muted { color: #6b6b66; font-size: .875rem; margin: 0 0 .5rem; }
                    .amount { font-size: 1.75rem; font-weight: 600; margin: .5rem 0 1rem; }
                    label { display: block; font-size: .875rem; margin-bottom: .75rem; }
                    input { display: block; width: 100%; margin-top: .25rem; padding: .625rem .75rem; border: 1px solid #d4d4cf; border-radius: .625rem; font: inherit; }
                    button { width: 100%; margin-top: .5rem; padding: .75rem; border: 0; border-radius: .75rem; background: #1c1c1a; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
                    button:disabled { opacity: .5; cursor: not-allowed; }
                    .error { color: #b42318; font-size: .875rem; }
                </style>
            </head>
            <body>
                <main>
                    $store
                    <h1>$title</h1>
                    $body
                </main>
            </body>
            </html>
            HTML;
    }
}
