<?php

namespace Leaf\Shop\Models;

class ShippingUpdate extends Model
{
    protected $table = 'shop_shipping_updates';

    protected $fillable = ['order_id', 'message', 'tracking_id', 'carrier', 'estimated_delivery_date'];

    public function order()
    {
        return $this->belongsTo(Order::class, 'order_id');
    }
}
