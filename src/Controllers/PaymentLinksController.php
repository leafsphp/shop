<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Events;
use Leaf\Shop\Models\PaymentLink;
use Leaf\Shop\Models\Product;

class PaymentLinksController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('orders.read')) {
            return $denied;
        }

        $links = PaymentLink::with('product')
            ->withCount(['orders as payments' => fn ($order) => $order->whereIn('status', ['paid', 'completed'])])
            ->withSum(['orders as collected' => fn ($order) => $order->whereIn('status', ['paid', 'completed'])], 'total')
            ->latest()
            ->get();

        return response()->json($links);
    }

    public function store()
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $data = $this->fields();

        if ($errors = $this->check($data)) {
            return $this->invalid($errors);
        }

        $link = PaymentLink::create($data + ['token' => $this->token()]);

        Events::fire('payment_link.created', $link);

        return response()->json($link->load('product'), 201);
    }

    /**
     * Pause or reopen a link, or change its title
     */
    public function update($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $link = PaymentLink::find($id);

        if (!$link) {
            return $this->notFound('Payment link');
        }

        $input = request()->get(['title', 'status'], false);
        $changes = [];

        if (isset($input['title']) && trim((string) $input['title']) !== '') {
            $changes['title'] = trim((string) $input['title']);
        }

        if (isset($input['status'])) {
            if (!in_array($input['status'], ['active', 'disabled'], true)) {
                return $this->invalid(['status' => 'A link is either active or disabled']);
            }

            $changes['status'] = $input['status'];
        }

        $link->update($changes);

        return response()->json($link->load('product'));
    }

    public function destroy($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $link = PaymentLink::find($id);

        if (!$link) {
            return $this->notFound('Payment link');
        }

        // orders keep their record of where they came from, the link just stops working
        $link->delete();

        return response()->json(['deleted' => true]);
    }

    protected function fields(): array
    {
        $input = request()->get(['title', 'description', 'amount', 'product_id', 'quantity', 'single_use'], false);
        $product = !empty($input['product_id']) ? Product::find($input['product_id']) : null;

        return [
            'title' => trim((string) ($input['title'] ?? '')) ?: ($product?->name ?? ''),
            'description' => $input['description'] ?? null,
            'amount' => $product ? null : (isset($input['amount']) && $input['amount'] !== '' ? (float) $input['amount'] : null),
            'product_id' => $product?->id,
            'quantity' => max(1, (int) ($input['quantity'] ?? 1)),
            'single_use' => $this->flag($input['single_use'] ?? null),
        ];
    }

    protected function check(array $data): array
    {
        $errors = [];

        if ($data['title'] === '') {
            $errors['title'] = 'Give the link a title';
        }

        if (!$data['product_id'] && ($data['amount'] ?? 0) <= 0) {
            $errors['amount'] = 'Set an amount, or pick a product';
        }

        $sent = request()->get('product_id', false);

        if (!empty($sent) && !$data['product_id']) {
            $errors['product_id'] = 'That product does not exist';
        }

        return $errors;
    }

    protected function token(): string
    {
        do {
            $token = substr(bin2hex(random_bytes(8)), 0, 10);
        } while (PaymentLink::where('token', $token)->exists());

        return $token;
    }
}
