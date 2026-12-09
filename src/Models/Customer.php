<?php

namespace Counter\Models;

class Customer extends Model
{
    protected $table = 'counter_customers';

    protected $fillable = ['name', 'email', 'phone', 'address', 'city', 'country', 'notes'];

    public function orders()
    {
        return $this->hasMany(Order::class, 'customer_id');
    }
}
