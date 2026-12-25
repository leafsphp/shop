<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Models\Product;

/**
 * Someone else took the stock between the check and the order
 */
class OutOfStock extends \RuntimeException
{
    public function __construct(public Product $product, public int $quantity)
    {
        parent::__construct("Not enough {$product->name} left");
    }
}
