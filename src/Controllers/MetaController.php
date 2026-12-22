<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Permissions;
use Leaf\Shop\Models\Customer;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\Product;

class MetaController extends Controller
{
    /**
     * What the admin needs to start: store settings and headline numbers
     */
    public function index()
    {
        $earning = ['paid', 'completed'];

        // revenue per day for the last 30 days, with the empty days filled in
        $since = tick()->subtract(29, 'day')->format('YYYY-MM-DD');
        $byDay = [];

        foreach (Order::whereIn('status', $earning)->where('created_at', '>=', "$since 00:00:00")->get() as $order) {
            $day = $order->created_at->format('Y-m-d');
            $byDay[$day] = ($byDay[$day] ?? 0) + $order->total;
        }

        $sales = [];

        for ($offset = 29; $offset >= 0; $offset--) {
            $day = tick()->subtract($offset, 'day')->format('YYYY-MM-DD');
            $sales[] = ['date' => $day, 'total' => (float) ($byDay[$day] ?? 0)];
        }

        return response()->json([
            'version' => Core::VERSION,
            'name' => Core::config('name'),
            'currency' => Core::config('currency'),
            'payments' => \Leaf\Shop\Services\Payments::enabled(),
            'channels' => [
                'email' => \Leaf\Shop\Notifications::available(),
                'order_emails' => \Leaf\Shop\Notifications::enabled(),
                'sms' => \Leaf\Shop\Sms::enabled(),
            ],
            'unguarded' => Core::unguarded(),
            'role' => Permissions::role()['name'] ?? null,
            'user' => Permissions::actor(),
            'standalone' => (bool) Core::config('standalone'),
            'store_url' => Core::config('store_url'),
            'can' => Permissions::granted(),
            'stats' => [
                'products' => Product::where('status', 'active')->count(),
                'orders' => Order::count(),
                'open_orders' => Order::whereIn('status', ['pending', 'paid'])->count(),
                'customers' => Customer::count(),
                'revenue' => Permissions::can('finance.read') ? (float) Order::whereIn('status', $earning)->sum('total') : null,
                'sold' => (int) \Leaf\Shop\Models\OrderItem::whereHas(
                    'order',
                    fn ($query) => $query->whereIn('status', $earning)
                )->sum('quantity'),
            ],
            'sales' => Permissions::can('finance.read') ? $sales : [],
            'recent_orders' => Permissions::can('orders.read') ? Order::with('customer')->latest()->limit(5)->get() : [],
            'to_process' => Permissions::can('orders.read') ? Order::with('customer')->where('status', 'paid')->oldest()->limit(3)->get() : [],
            'low_stock' => Product::where('status', 'active')
                ->where('track_stock', true)
                ->where('stock', '<=', 5)
                ->orderBy('stock')
                ->limit(3)
                ->get(),
        ]);
    }
}
