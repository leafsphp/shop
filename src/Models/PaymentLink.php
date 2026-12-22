<?php

namespace Leaf\Shop\Models;

use Leaf\Shop\Core;

class PaymentLink extends Model
{
    protected $table = 'shop_payment_links';

    protected $fillable = [
        'token',
        'title',
        'description',
        'amount',
        'currency',
        'product_id',
        'quantity',
        'single_use',
        'status',
    ];

    protected $casts = [
        'amount' => 'float',
        'quantity' => 'integer',
        'single_use' => 'boolean',
    ];

    protected $appends = ['url'];

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function orders()
    {
        return $this->hasMany(Order::class, 'payment_link_id');
    }

    public function getUrlAttribute(): string
    {
        return Core::url('pay/' . $this->token);
    }

    /**
     * What one payment on this link costs: the amount, or the product's
     * current price times the quantity
     */
    public function price(): float
    {
        if ($this->product_id) {
            $quantity = max(1, (int) $this->quantity);

            return (float) ($this->product?->priceFor($quantity) ?? 0) * $quantity;
        }

        return (float) $this->amount;
    }
}
