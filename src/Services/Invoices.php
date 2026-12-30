<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Events;
use Leaf\Shop\Models\Invoice;
use Leaf\Shop\Models\Order;

/**
 * Invoices are a snapshot: the lines and total are copied when the invoice
 * is issued, so editing a product later never rewrites a document a
 * customer already holds.
 */
class Invoices
{
    /** Why the last call failed */
    public static array $errors = [];

    /**
     * The invoice for an order, issuing it the first time it is asked for
     */
    public static function forOrder(Order $order): Invoice
    {
        $existing = Invoice::where('order_id', $order->id)->first();

        if ($existing) {
            return $existing;
        }

        $order->loadMissing('customer', 'items');

        $lines = [];

        foreach ($order->items as $item) {
            $lines[] = ['name' => $item->name, 'quantity' => (int) $item->quantity, 'amount' => (float) $item->amount];
        }

        // the total includes delivery, so the lines have to as well
        if ((float) $order->delivery_fee > 0) {
            $lines[] = [
                'name' => 'Delivery' . ($order->delivery_zone ? " ({$order->delivery_zone})" : ''),
                'quantity' => 1,
                'amount' => (float) $order->delivery_fee,
            ];
        }

        $paid = in_array($order->status, ['paid', 'completed'], true);

        return static::create([
            'order_id' => $order->id,
            'customer_name' => $order->customer->name ?? 'Walk-in customer',
            'customer_email' => $order->customer->email ?? null,
            'customer_address' => $order->address ?: ($order->customer->address ?? null),
            'items' => $lines,
            'total' => (float) $order->total,
            'currency' => $order->currency,
            'status' => $paid ? 'paid' : 'unpaid',
            'paid_at' => $paid ? date('Y-m-d H:i:s') : null,
        ]);
    }

    /**
     * An invoice that is not tied to an order: a quote that became a job,
     * a service, a one-off charge
     */
    public static function adHoc(array $data): ?Invoice
    {
        static::$errors = [];

        $lines = [];

        foreach ((array) ($data['items'] ?? []) as $line) {
            $name = trim((string) ($line['name'] ?? ''));
            $amount = (float) ($line['amount'] ?? 0);
            $quantity = max(1, (int) ($line['quantity'] ?? 1));

            if ($name === '' && $amount == 0) {
                continue;
            }

            if ($name === '') {
                static::$errors['items'] = 'Every line needs a description';

                continue;
            }

            if ($amount < 0) {
                static::$errors['items'] = 'A line cannot have a negative amount';

                continue;
            }

            $lines[] = ['name' => $name, 'quantity' => $quantity, 'amount' => $amount];
        }

        if (!$lines && !isset(static::$errors['items'])) {
            static::$errors['items'] = 'Add at least one line';
        }

        if (trim((string) ($data['customer_name'] ?? '')) === '') {
            static::$errors['customer_name'] = 'Who is this invoice for?';
        }

        if (static::$errors) {
            return null;
        }

        return static::create([
            'customer_name' => trim($data['customer_name']),
            'customer_email' => trim((string) ($data['customer_email'] ?? '')) ?: null,
            'customer_address' => $data['customer_address'] ?? null,
            'notes' => $data['notes'] ?? null,
            'items' => $lines,
            'total' => array_sum(array_map(fn ($line) => $line['amount'] * $line['quantity'], $lines)),
            'currency' => Core::config('currency'),
            'status' => 'unpaid',
        ]);
    }

    /**
     * Mark an invoice paid. Safe to call twice.
     */
    public static function markPaid(Invoice $invoice): Invoice
    {
        if ($invoice->status === 'paid') {
            return $invoice;
        }

        $invoice->update(['status' => 'paid', 'paid_at' => date('Y-m-d H:i:s')]);

        Events::fire('invoice.paid', $invoice);

        return $invoice;
    }

    /**
     * An order was paid: its invoice, if one was issued, follows
     */
    public static function settled(Order $order): void
    {
        $invoice = Invoice::where('order_id', $order->id)->first();

        if ($invoice && $invoice->status === 'unpaid') {
            static::markPaid($invoice);
        }
    }

    protected static function create(array $data): Invoice
    {
        return (new Invoice())->getConnection()->transaction(function () use ($data) {
            $last = Invoice::max('id') ?? 0;

            do {
                $last++;
                $number = Core::config('invoice_prefix') . str_pad((string) $last, 4, '0', STR_PAD_LEFT);
            } while (Invoice::where('number', $number)->exists());

            $invoice = Invoice::create($data + [
                'number' => $number,
                'token' => bin2hex(random_bytes(16)),
                'issued_at' => date('Y-m-d H:i:s'),
            ]);

            Events::fire('invoice.created', $invoice);

            return $invoice;
        });
    }
}
