<?php

namespace Leaf\Shop\Models;

class DeliveryZone extends Model
{
    protected $table = 'shop_delivery_zones';

    protected $fillable = ['name', 'fee', 'note', 'active'];

    protected $casts = [
        'fee' => 'float',
        'active' => 'boolean',
    ];
}
