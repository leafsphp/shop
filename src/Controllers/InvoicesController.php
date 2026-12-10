<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\Invoice;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Services\Invoices;

class InvoicesController extends Controller
{
    public function index()
    {
        return response()->json(Invoice::latest()->get());
    }

    public function show($id)
    {
        $invoice = Invoice::find($id);

        return $invoice ? response()->json($invoice) : $this->notFound('Invoice');
    }

    /**
     * Issue an invoice for an order (order_id) or an ad hoc one (customer and items)
     */
    public function store()
    {
        $orderId = request()->get('order_id', false);

        if ($orderId) {
            $order = Order::find($orderId);

            if (!$order) {
                return $this->notFound('Order');
            }

            return response()->json(Invoices::forOrder($order), 201);
        }

        $invoice = Invoices::adHoc([
            'customer_name' => request()->get('customer_name', false),
            'customer_email' => request()->get('customer_email', false),
            'customer_address' => request()->get('customer_address', false),
            'notes' => request()->get('notes', false),
            'items' => $this->listing(request()->get('items', false)),
        ]);

        if (!$invoice) {
            return $this->invalid(Invoices::$errors);
        }

        return response()->json($invoice, 201);
    }

    public function paid($id)
    {
        $invoice = Invoice::find($id);

        if (!$invoice) {
            return $this->notFound('Invoice');
        }

        return response()->json(Invoices::markPaid($invoice));
    }
}
