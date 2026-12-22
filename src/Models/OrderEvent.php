<?php

namespace Leaf\Shop\Models;

/**
 * One line of an order's history: what happened, and who did it
 */
class OrderEvent extends Model
{
    protected $table = 'shop_order_events';

    protected $fillable = ['order_id', 'type', 'message', 'detail', 'actor'];

    protected $casts = [
        'order_id' => 'integer',
    ];
}
