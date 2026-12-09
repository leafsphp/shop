<?php

namespace Leaf\Shop\Models;

class Category extends Model
{
    protected $table = 'shop_categories';

    protected $fillable = ['title', 'description'];

    public function products()
    {
        return $this->belongsToMany(Product::class, 'shop_category_product', 'category_id', 'product_id');
    }
}
