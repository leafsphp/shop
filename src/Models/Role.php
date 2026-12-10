<?php

namespace Leaf\Shop\Models;

class Role extends Model
{
    protected $table = 'shop_roles';

    protected $fillable = ['slug', 'name', 'description', 'permissions', 'system'];

    protected $casts = [
        'permissions' => 'array',
        'system' => 'boolean',
    ];
}
