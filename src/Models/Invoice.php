<?php

namespace Leaf\Shop\Models;

use Leaf\Shop\Core;

class Invoice extends Model
{
    protected $table = 'shop_invoices';

    protected $fillable = [
        'number',
        'token',
        'order_id',
        'customer_name',
        'customer_email',
        'customer_address',
        'items',
        'total',
        'currency',
        'notes',
        'status',
        'issued_at',
        'paid_at',
    ];

    protected $casts = [
        'items' => 'array',
        'total' => 'float',
    ];

    protected $appends = ['url'];

    public function order()
    {
        return $this->belongsTo(Order::class, 'order_id');
    }

    public function getUrlAttribute(): string
    {
        return Core::url('invoice/' . $this->token);
    }
}
