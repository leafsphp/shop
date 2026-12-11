<?php

namespace Leaf\Shop\Models;

class Product extends Model
{
    protected $table = 'shop_products';

    protected $fillable = [
        'name',
        'sku',
        'barcode',
        'description',
        'price',
        'track_stock',
        'stock',
        'committed',
        'images',
        'variants',
        'physical',
        'is_featured',
        'status',
    ];

    protected $casts = [
        'price' => 'float',
        'stock' => 'integer',
        'committed' => 'integer',
        'track_stock' => 'boolean',
        'physical' => 'boolean',
        'is_featured' => 'boolean',
        'images' => 'array',
        'variants' => 'array',
    ];

    public function categories()
    {
        return $this->belongsToMany(Category::class, 'shop_category_product', 'product_id', 'category_id');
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
