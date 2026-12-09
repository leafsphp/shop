<?php

namespace Leaf\Shop\Models;

class Customer extends Model
{
    protected $table = 'shop_customers';

    protected $fillable = ['name', 'email', 'phone', 'address', 'city', 'country', 'notes'];

    public function orders()
    {
        return $this->hasMany(Order::class, 'customer_id');
    }
}
