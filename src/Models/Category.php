<?php

namespace Counter\Models;

class Category extends Model
{
    protected $table = 'counter_categories';

    protected $fillable = ['title', 'description'];

    public function products()
    {
        return $this->belongsToMany(Product::class, 'counter_category_product', 'category_id', 'product_id');
    }
}
