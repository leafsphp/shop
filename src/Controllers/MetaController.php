<?php

namespace Shop\Controllers;

use Shop\Core;
use Shop\Models\Customer;
use Shop\Models\Order;
use Shop\Models\Product;

class MetaController extends Controller
{
    /**
     * What the admin needs to start: store settings and headline numbers
     */
    public function index()
    {
        $earning = ['paid', 'completed'];

        return response()->json([
            'version' => Core::VERSION,
            'name' => Core::config('name'),
            'currency' => Core::config('currency'),
            'payments' => \Shop\Services\Payments::enabled(),
            'stats' => [
                'products' => Product::where('status', 'active')->count(),
                'orders' => Order::count(),
                'open_orders' => Order::whereIn('status', ['pending', 'paid'])->count(),
                'customers' => Customer::count(),
                'revenue' => (float) Order::whereIn('status', $earning)->sum('total'),
            ],
            'recent_orders' => Order::with('customer')->latest()->limit(5)->get(),
        ]);
    }
}
