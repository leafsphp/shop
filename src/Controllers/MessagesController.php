<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\Customer;
use Leaf\Shop\Models\Message;
use Leaf\Shop\Notifications;
use Leaf\Shop\Sms;

/**
 * What the shop has sent, and a way to write to one customer by hand
 */
class MessagesController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('orders.read')) {
            return $denied;
        }

        $customer = request()->get('customer_id', false);
        $order = request()->get('order_id', false);

        $messages = Message::query()
            ->when($customer, fn ($query) => $query->where('customer_id', (int) $customer))
            ->when($order, fn ($query) => $query->where('order_id', (int) $order))
            ->latest()
            ->limit(100)
            ->get();

        return response()->json($messages);
    }

    /**
     * Email or text one customer
     */
    public function send($id)
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        $customer = Customer::find($id);

        if (!$customer) {
            return $this->notFound('Customer');
        }

        $channel = request()->get('channel', false);
        $subject = trim((string) request()->get('subject', false));
        $body = trim((string) request()->get('body', false));
        $errors = [];

        if (!in_array($channel, ['email', 'sms'], true)) {
            $errors['channel'] = 'Choose email or SMS';
        }

        if ($body === '') {
            $errors['body'] = 'Write a message';
        }

        if ($channel === 'email') {
            if (!$customer->email) {
                $errors['channel'] = 'This customer has no email address';
            } elseif (!Notifications::available()) {
                $errors['channel'] = 'Email is not set up. Install leafs/mail or set a transport in config/shop.php';
            }

            if ($subject === '') {
                $errors['subject'] = 'Give the email a subject';
            }
        }

        if ($channel === 'sms') {
            if (!$customer->phone) {
                $errors['channel'] = 'This customer has no phone number';
            } elseif (!Sms::enabled()) {
                $errors['channel'] = 'SMS is not set up. Add an sms driver in config/shop.php';
            }
        }

        if ($errors) {
            return $this->invalid($errors);
        }

        $context = ['event' => 'manual', 'customer_id' => $customer->id];

        $sent = $channel === 'email'
            ? Notifications::send($customer->email, (string) $customer->name, $subject, Notifications::plain($body), $context)
            : Sms::send($customer->phone, $body, $context);

        $record = Message::where('customer_id', $customer->id)->latest('id')->first();

        if (!$sent) {
            return response()->json(['error' => 'The message could not be sent', 'message' => $record], 502);
        }

        return response()->json($record, 201);
    }
}
