<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Product;

/**
 * Write the store's products as a CSV in Shopify's product format, so the
 * file opens in Shopify, in a spreadsheet, or in another Shoply store.
 *
 * The first row of a product carries its details. Every picture after the
 * first gets a row of its own, the way Shopify writes them.
 */
class ShopifyExport
{
    public const COLUMNS = [
        'Title', 'URL handle', 'Description', 'Vendor', 'Type', 'Tags', 'Published on online store', 'Status',
        'SKU', 'Barcodes', 'Option1 name', 'Option1 value', 'Price', 'Charge tax', 'Inventory tracker',
        'Inventory quantity', 'Continue selling when out of stock', 'Requires shipping', 'Fulfillment service',
        'Product image URL', 'Image position', 'Gift card',
    ];

    /**
     * @param array $ids only these products, or every product when empty
     */
    public static function products(array $ids = []): string
    {
        $stream = fopen('php://temp', 'r+');

        static::write($stream, static::COLUMNS);

        $handles = [];

        Product::with('categories')->when($ids, fn ($query) => $query->whereIn('id', $ids))->orderBy('id')->chunk(200, function ($products) use ($stream, &$handles) {
            foreach ($products as $product) {
                $handle = static::handle((string) $product->name, $handles) ?: "product-{$product->id}";
                $handles[$handle] = true;

                $images = array_values(array_filter((array) $product->images));
                $active = $product->status === 'active';

                static::write($stream, [
                    'Title' => $product->name,
                    'URL handle' => $handle,
                    'Description' => static::html((string) $product->description),
                    'Vendor' => Core::config('name'),
                    'Type' => $product->categories->pluck('title')->implode(', '),
                    'Published on online store' => $active ? 'true' : 'false',
                    'Status' => $active ? 'active' : ($product->status === 'archived' ? 'archived' : 'draft'),
                    'SKU' => $product->sku,
                    'Barcodes' => static::barcode((string) $product->barcode),
                    'Option1 name' => 'Title',
                    'Option1 value' => 'Default Title',
                    'Price' => number_format((float) $product->price, 2, '.', ''),
                    'Charge tax' => 'true',
                    'Inventory tracker' => $product->track_stock ? 'shopify' : '',
                    'Inventory quantity' => $product->track_stock ? (int) $product->stock : '',
                    'Continue selling when out of stock' => 'deny',
                    'Requires shipping' => $product->physical ? 'true' : 'false',
                    'Fulfillment service' => 'manual',
                    'Product image URL' => isset($images[0]) ? static::link($images[0]) : '',
                    'Image position' => isset($images[0]) ? 1 : '',
                    'Gift card' => 'false',
                ]);

                foreach (array_slice($images, 1) as $index => $image) {
                    static::write($stream, [
                        'URL handle' => $handle,
                        'Product image URL' => static::link($image),
                        'Image position' => $index + 2,
                    ]);
                }
            }
        });

        rewind($stream);

        $csv = stream_get_contents($stream);

        fclose($stream);

        return $csv;
    }

    /**
     * One line of the file, with a cell for every column
     */
    protected static function write($stream, array $row): void
    {
        $cells = array_is_list($row) ? $row : array_map(fn ($column) => $row[$column] ?? '', static::COLUMNS);

        fputcsv($stream, $cells, ',', '"', '');
    }

    /**
     * black-sunglasses from "Black Sunglasses". A name already used gets a number.
     */
    protected static function handle(string $name, array $taken): string
    {
        $text = function_exists('iconv') ? (string) @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name) : $name;
        $handle = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($text)), '-');

        if ($handle === '' || !isset($taken[$handle])) {
            return $handle;
        }

        for ($count = 2; isset($taken["$handle-$count"]); $count++);

        return "$handle-$count";
    }

    /**
     * Shoply keeps descriptions as plain text; Shopify expects HTML
     */
    protected static function html(string $text): string
    {
        $text = trim($text);

        if ($text === '') {
            return '';
        }

        $paragraphs = preg_split("/\n\s*\n/", str_replace("\r", '', $text));

        return implode('', array_map(
            fn ($paragraph) => '<p>' . nl2br(htmlspecialchars(trim($paragraph), ENT_QUOTES, 'UTF-8'), false) . '</p>',
            $paragraphs
        ));
    }

    /**
     * Shopify's Barcodes cell holds a list, with ; between codes and : after
     * a type. A code that contains either has to escape it.
     */
    protected static function barcode(string $code): string
    {
        return str_replace(['\\', ';', ':'], ['\\\\', '\\;', '\\:'], $code);
    }

    /**
     * Pictures uploaded here are stored by path. Another system needs the full address.
     */
    protected static function link(string $image): string
    {
        if (preg_match('#^https?://#i', $image)) {
            return $image;
        }

        return rtrim(Core::config('url') ?? request()->getUrl(), '/') . '/' . ltrim($image, '/');
    }
}
