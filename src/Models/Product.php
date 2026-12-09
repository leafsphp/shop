<?php

namespace Counter\Models;

class Product extends Model
{
    protected $table = 'counter_products';

    protected $fillable = [
        'name',
        'description',
        'price',
        'track_stock',
        'stock',
        'images',
        'variants',
        'physical',
        'is_featured',
        'status',
    ];

    protected $casts = [
        'price' => 'float',
        'stock' => 'integer',
        'track_stock' => 'boolean',
        'physical' => 'boolean',
        'is_featured' => 'boolean',
        'images' => 'array',
        'variants' => 'array',
    ];

    public function categories()
    {
        return $this->belongsToMany(Category::class, 'counter_category_product', 'product_id', 'category_id');
    }

    public function orderItems()
    {
        return $this->hasMany(OrderItem::class, 'product_id');
    }

    /**
     * Can this many units be sold right now?
     */
    public function hasStock(int $quantity = 1): bool
    {
        return !$this->track_stock || $this->stock >= $quantity;
    }
}
