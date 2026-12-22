<?php

namespace Leaf\Shop\Models;

class ShippingUpdate extends Model
{
    protected $table = 'shop_shipping_updates';

    protected $fillable = ['order_id', 'message', 'tracking_id', 'carrier', 'estimated_delivery_date', 'status', 'courier_name', 'courier_phone'];

    public const STATUSES = [
        'preparing' => 'Preparing',
        'ready_for_pickup' => 'Ready for pickup',
        'out_for_delivery' => 'Out for delivery',
        'delivered' => 'Delivered',
        'failed' => 'Delivery failed',
    ];

    public function order()
    {
        return $this->belongsTo(Order::class, 'order_id');
    }
}
