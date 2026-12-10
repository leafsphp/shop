<?php

namespace Leaf\Shop\Models;

class Order extends Model
{
    public const STATUSES = ['pending', 'paid', 'completed', 'cancelled', 'failed'];

    protected $table = 'shop_orders';

    protected $fillable = [
        'customer_id',
        'total',
        'currency',
        'address',
        'notes',
        'payment_reference',
        'payment_provider',
        'token',
        'payment_link_id',
        'return_url',
        'source',
        'status',
    ];

    // the token is what lets a customer see their own order: never list it
    protected $hidden = ['token', 'return_url'];

    protected $casts = [
        'total' => 'float',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class, 'order_id');
    }

    public function shippingUpdates()
    {
        return $this->hasMany(ShippingUpdate::class, 'order_id');
    }
}
