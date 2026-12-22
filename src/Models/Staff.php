<?php

namespace Leaf\Shop\Models;

class Staff extends Model
{
    protected $table = 'shop_staff';

    protected $fillable = ['user_id', 'name', 'email', 'role_id', 'password', 'failed_logins', 'locked_until'];

    // sign-in details never leave the server
    protected $hidden = ['password', 'failed_logins', 'locked_until'];

    protected $casts = [
        'role_id' => 'integer',
        'failed_logins' => 'integer',
    ];

    public function role()
    {
        return $this->belongsTo(Role::class);
    }
}
