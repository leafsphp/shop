<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\Customer;

class CustomersController extends Controller
{
    public function index()
    {
        $customers = Customer::withCount('orders')
            ->withSum(['orders as spent' => fn ($query) => $query->whereIn('status', ['paid', 'completed'])], 'total')
            ->latest()
            ->get();

        return response()->json($customers);
    }

    public function show($id)
    {
        $customer = Customer::with(['orders' => fn ($query) => $query->latest()])->find($id);

        return $customer ? response()->json($customer) : $this->notFound('Customer');
    }
}
