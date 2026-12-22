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
        'price_tiers',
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
        'price_tiers' => 'array',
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
     * The price of one unit when this many are bought together. A tier
     * applies from its `min` quantity up, and the largest one reached wins.
     */
    public function priceFor(int $quantity = 1): float
    {
        $price = (float) $this->price;
        $reached = 0;

        foreach ((array) $this->price_tiers as $tier) {
            $min = (int) ($tier['min'] ?? 0);

            if ($min > $reached && $quantity >= $min) {
                $reached = $min;
                $price = (float) $tier['price'];
            }
        }

        return $price;
    }

    /**
     * Tidy tiers that came from a form: whole quantities, sorted, no blanks
     */
    public static function tiers($value): array
    {
        if (is_string($value)) {
            $value = json_decode($value, true);
        }

        $tiers = [];

        foreach ((array) $value as $tier) {
            if (!is_array($tier) || !is_numeric($tier['min'] ?? null) || !is_numeric($tier['price'] ?? null)) {
                continue;
            }

            $tiers[] = ['min' => (int) $tier['min'], 'price' => round((float) $tier['price'], 2)];
        }

        usort($tiers, fn ($a, $b) => $a['min'] <=> $b['min']);

        return $tiers;
    }

    /**
     * Can this many units be sold right now?
     */
    public function hasStock(int $quantity = 1): bool
    {
        return !$this->track_stock || $this->stock >= $quantity;
    }
}
