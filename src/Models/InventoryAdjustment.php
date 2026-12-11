<?php

namespace Leaf\Shop\Models;

class InventoryAdjustment extends Model
{
    protected $table = 'shop_inventory_adjustments';

    protected $fillable = [
        'product_id', 'activity', 'reference', 'note', 'user_id', 'created_by',
        'unavailable', 'unavailable_change', 'committed', 'committed_change',
        'available', 'available_change', 'on_hand', 'on_hand_change',
    ];

    protected $casts = [
        'unavailable' => 'integer', 'unavailable_change' => 'integer',
        'committed' => 'integer', 'committed_change' => 'integer',
        'available' => 'integer', 'available_change' => 'integer',
        'on_hand' => 'integer', 'on_hand_change' => 'integer',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}
