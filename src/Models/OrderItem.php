<?php

namespace Counter\Models;

class OrderItem extends Model
{
    protected $table = 'counter_order_items';

    protected $fillable = ['order_id', 'product_id', 'name', 'quantity', 'amount'];

    protected $casts = [
        'amount' => 'float',
        'quantity' => 'integer',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function order()
    {
        return $this->belongsTo(Order::class, 'order_id');
    }
}
