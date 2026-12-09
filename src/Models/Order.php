<?php

namespace Shop\Models;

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
        'source',
        'status',
    ];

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
