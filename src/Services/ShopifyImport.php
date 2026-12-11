<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Models\Category;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Inventory;

/**
 * Import products from a Shopify "products_export.csv".
 *
 * Shopify writes one row per variant, plus extra rows that only carry an
 * extra image. Shoply has no variants yet, so the first variant of each
 * product becomes the product and the other variant rows are skipped and
 * counted in the report: nothing is silently dropped.
 *
 * Re-running the same file is safe. A row updates the product that has the
 * same SKU (or, with no SKU, the same name) instead of creating a copy.
 */
class ShopifyImport
{
    /**
     * @return array{created:int,updated:int,skipped_variants:int,drafts:int,errors:array,rows:array}
     */
    public static function products(string $csv, bool $dryRun = false): array
    {
        $report = ['created' => 0, 'updated' => 0, 'skipped_variants' => 0, 'drafts' => 0, 'errors' => [], 'rows' => []];

        $rows = static::parse($csv);

        if (!$rows) {
            $report['errors'][] = 'The file is empty or is not a CSV';

            return $report;
        }

        $header = array_map(fn ($name) => strtolower(trim((string) $name)), array_shift($rows));

        foreach (['handle', 'title'] as $required) {
            if (!in_array($required, $header, true)) {
                $report['errors'][] = "This does not look like a Shopify product export: no \"$required\" column";

                return $report;
            }
        }

        // group the rows by handle, keeping the order they appear in
        $products = [];

        foreach ($rows as $index => $cells) {
            if (count($cells) === 1 && trim((string) $cells[0]) === '') {
                continue;
            }

            $row = [];

            foreach ($header as $at => $name) {
                $row[$name] = trim((string) ($cells[$at] ?? ''));
            }

            if ($row['handle'] === '') {
                $report['errors'][] = 'Row ' . ($index + 2) . ' has no handle and was skipped';

                continue;
            }

            $products[$row['handle']][] = $row;
        }

        foreach ($products as $handle => $group) {
            $first = $group[0];

            if ($first['title'] === '') {
                $report['errors'][] = "$handle has no title and was skipped";

                continue;
            }

            $images = [];
            $variants = 0;

            foreach ($group as $row) {
                if (($row['image src'] ?? '') !== '') {
                    $images[(int) ($row['image position'] ?? 0) ?: count($images) + 1] = $row['image src'];
                }

                // a row with a price or an option value is a variant; image-only rows are not
                if (($row['variant price'] ?? '') !== '' || ($row['option1 value'] ?? '') !== '') {
                    $variants++;
                }
            }

            ksort($images);

            $skipped = max(0, $variants - 1);
            $report['skipped_variants'] += $skipped;

            $tracks = strtolower($first['variant inventory tracker'] ?? '') === 'shopify';
            $status = strtolower($first['status'] ?? 'active');
            $price = (float) str_replace(',', '', $first['variant price'] ?? '0');
            $sku = $first['variant sku'] ?? '';
            $barcode = $first['variant barcode'] ?? '';

            if ($price < 0) {
                $report['errors'][] = "$handle has a negative price and was skipped";

                continue;
            }

            $data = [
                'name' => $first['title'],
                'sku' => $sku !== '' ? $sku : null,
                'barcode' => $barcode !== '' ? ltrim($barcode, "'") : null,
                'description' => static::text($first['body (html)'] ?? ''),
                'price' => $price,
                'track_stock' => $tracks,
                'stock' => $tracks ? max(0, (int) ($first['variant inventory qty'] ?? 0)) : 0,
                'physical' => strtolower($first['variant requires shipping'] ?? 'true') !== 'false',
                'is_featured' => false,
                'status' => $status === 'active' ? 'active' : 'archived',
                'images' => array_values($images),
            ];

            if ($status !== 'active') {
                $report['drafts']++;
            }

            $categories = array_values(array_filter(array_map('trim', explode(',', ($first['type'] ?? '') !== '' ? $first['type'] : ($first['product category'] ?? '')))));

            $existing = static::find($data);
            $result = $existing ? 'updated' : 'created';

            // a barcode or SKU that belongs to a different product would break the unique check
            foreach (['sku', 'barcode'] as $column) {
                if ($data[$column] && Product::where($column, $data[$column])->when($existing, fn ($query) => $query->where('id', '!=', $existing->id))->exists()) {
                    $report['errors'][] = "$handle: another product already uses $column {$data[$column]}, so it was left empty";
                    $data[$column] = null;
                }
            }

            $report[$result]++;
            $report['rows'][] = ['handle' => $handle, 'name' => $data['name'], 'result' => $result, 'skipped_variants' => $skipped];

            if ($dryRun) {
                continue;
            }

            $product = $existing ?: new Product();

            // stock goes through the ledger so the import shows in the history
            $stock = (int) ($data['stock'] ?? 0);
            unset($data['stock']);

            $product->fill($data)->save();

            if ($product->track_stock) {
                Inventory::set($product, $stock, 'csv_import', ['by' => 'Import']);
            }

            $ids = [];

            foreach ($categories as $title) {
                $ids[] = Category::firstOrCreate(['title' => $title])->id;
            }

            $product->categories()->sync($ids);
        }

        return $report;
    }

    /**
     * The product a row refers to: same SKU, else same name when it has no SKU
     */
    protected static function find(array $data): ?Product
    {
        if ($data['sku']) {
            return Product::where('sku', $data['sku'])->first();
        }

        return Product::where('name', $data['name'])->whereNull('sku')->first();
    }

    /**
     * Shopify descriptions are HTML. Keep the text and the paragraph breaks.
     */
    protected static function text(string $html): ?string
    {
        if ($html === '') {
            return null;
        }

        $html = preg_replace('#<\s*(br|/p|/li|/h[1-6])\s*/?>#i', "\n", $html);
        $text = trim(preg_replace("/\n{3,}/", "\n\n", html_entity_decode(strip_tags($html), ENT_QUOTES, 'UTF-8')));

        return $text === '' ? null : $text;
    }

    /**
     * Parse CSV text, allowing quoted fields that contain commas and new lines
     */
    protected static function parse(string $csv): array
    {
        $csv = preg_replace('/^\xEF\xBB\xBF/', '', $csv);
        $stream = fopen('php://temp', 'r+');

        fwrite($stream, $csv);
        rewind($stream);

        $rows = [];

        while (($cells = fgetcsv($stream, 0, ',', '"', '')) !== false) {
            $rows[] = $cells;
        }

        fclose($stream);

        return $rows;
    }
}
