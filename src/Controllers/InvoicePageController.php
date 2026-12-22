<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Invoice;
use Leaf\Shop\Services\Payments;

/**
 * The hosted invoice: a print-ready page behind an unguessable link. Use
 * the Print button, then Save as PDF, to get a PDF copy.
 */
class InvoicePageController
{
    public function show($token)
    {
        $invoice = Invoice::with('order')->where('token', (string) $token)->first();

        if (!$invoice) {
            return response()->markup($this->wrap('Invoice', '<p>This invoice link is not valid.</p>'), 404);
        }

        $store = $this->e((string) Core::config('name'));
        $customer = $this->e($invoice->customer_name);
        $email = $invoice->customer_email ? '<br>' . $this->e($invoice->customer_email) : '';
        $address = $invoice->customer_address ? '<br>' . nl2br($this->e($invoice->customer_address)) : '';
        $number = $this->e($invoice->number);
        $issued = $invoice->issued_at ? date('j M Y', strtotime((string) $invoice->issued_at)) : '';
        $paid = $invoice->status === 'paid';
        $stamp = $paid
            ? '<p class="paid">Paid' . ($invoice->paid_at ? ' on ' . date('j M Y', strtotime((string) $invoice->paid_at)) : '') . '</p>'
            : '<p class="due">Payment due</p>';

        $rows = '';

        foreach ($invoice->items as $line) {
            $rows .= '<tr><td>' . $this->e($line['name']) . '</td><td class="n">' . (int) $line['quantity'] . '</td><td class="n">'
                . $this->money($line['amount'], $invoice->currency) . '</td><td class="n">'
                . $this->money($line['amount'] * $line['quantity'], $invoice->currency) . '</td></tr>';
        }

        $total = $this->money($invoice->total, $invoice->currency);
        $notes = $invoice->notes ? '<p class="notes">' . nl2br($this->e($invoice->notes)) . '</p>' : '';
        $pay = '';

        if (!$paid && $invoice->order && $invoice->order->status === 'pending' && Payments::enabled()) {
            $pay = '<p class="actions"><a class="button" href="' . $this->e(Payments::link($invoice->order)) . '">Pay online</a></p>';
        }

        $print = request()->get('print', false) ? '<script>window.addEventListener("load", () => window.print());</script>' : '';

        $body = <<<HTML
            <header>
                <div><h1>Invoice $number</h1><p class="muted">$store<br>Issued $issued</p></div>
                $stamp
            </header>
            <section><p class="muted">Billed to</p><p>$customer$email$address</p></section>
            <table>
                <thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead>
                <tbody>$rows</tbody>
                <tfoot><tr><td colspan="3">Total</td><td class="n">$total</td></tr></tfoot>
            </table>
            $notes
            $pay
            <p class="actions noprint"><button onclick="window.print()">Print or save as PDF</button></p>
            $print
            HTML;

        return response()->markup($this->wrap('Invoice ' . $invoice->number, $body));
    }

    protected function money($amount, ?string $currency): string
    {
        return $this->e(($currency ?: '') . ' ' . number_format((float) $amount, 2));
    }

    protected function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
    }

    protected function wrap(string $title, string $body): string
    {
        $title = $this->e($title);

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
                    body { margin: 0; padding: 1.5rem; font: 15px/1.5 system-ui, sans-serif; background: #f6f6f4; color: #1c1c1a; }
                    main { max-width: 44rem; margin: 0 auto; background: #fff; border-radius: 1rem; padding: 2.5rem; box-shadow: 0 1px 3px rgb(0 0 0 / .08); }
                    header { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; }
                    h1 { font-size: 1.5rem; margin: 0 0 .25rem; text-wrap: balance; }
                    .muted { color: #6b6b66; margin: 0 0 1rem; }
                    .paid, .due { margin: 0; padding: .25rem .75rem; border-radius: .625rem; font-weight: 600; }
                    .paid { background: #d9f7c4; color: #0d4f1a; }
                    .due { background: #ffe8c7; color: #8a4b00; }
                    table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; }
                    th, td { padding: .625rem .5rem; border-bottom: 1px solid #e5e5e0; text-align: left; }
                    .n { text-align: right; font-variant-numeric: tabular-nums; }
                    tfoot td { font-weight: 700; border-bottom: 0; }
                    .notes { color: #6b6b66; text-wrap: pretty; }
                    .actions { margin-top: 1.5rem; }
                    button, .button { display: inline-block; padding: .625rem 1rem; border: 0; border-radius: .75rem; background: #1c1c1a; color: #fff; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
                    @media print { body { background: #fff; padding: 0; } main { box-shadow: none; padding: 0; max-width: none; } .noprint { display: none; } }
                </style>
            </head>
            <body><main>$body</main></body>
            </html>
            HTML;
    }
}
