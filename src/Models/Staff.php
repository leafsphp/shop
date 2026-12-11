<?php

namespace Leaf\Shop\Models;

class Staff extends Model
{
    protected $table = 'shop_staff';

    protected $fillable = ['user_id', 'name', 'email', 'role_id'];

    protected $casts = [
        'role_id' => 'integer',
    ];

    public function role()
    {
        return $this->belongsTo(Role::class);
    }
}
