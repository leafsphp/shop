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
        'fulfilment',
        'delivery_fee',
        'delivery_zone',
        'delivery_status',
        'tendered',
    ];

    // the token is what lets a customer see their own order: never list it
    protected $hidden = ['token', 'return_url'];

    protected $casts = [
        'total' => 'float',
        'delivery_fee' => 'float',
        'tendered' => 'float',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class, 'order_id');
    }

    /**
     * The printable receipt and the page a customer follows their order on.
     * Both are behind the order's token, so only add them for the admin.
     */
    public function getReceiptUrlAttribute(): ?string
    {
        return $this->token ? \Leaf\Shop\Core::url('receipt/' . $this->token) : null;
    }

    public function getTrackingUrlAttribute(): ?string
    {
        return $this->token ? \Leaf\Shop\Core::url('track/' . $this->token) : null;
    }

    public function shippingUpdates()
    {
        return $this->hasMany(ShippingUpdate::class, 'order_id');
    }
}
