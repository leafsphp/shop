<?php

namespace Leaf\Shop\Services;

use Leaf\Shop\Models\Category;
use Leaf\Shop\Models\Customer;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Inventory;

/**
 * Import products and customers from the CSV files Shopify exports.
 *
 * Products come from "products_export.csv". Shopify renamed its product
 * columns ("Variant Price" became "Price", "Handle" became "URL handle"),
 * and both sets of names are read.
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
     * Shopify's current product column names, and the older name each one replaced
     */
    protected const RENAMED = [
        'url handle' => 'handle',
        'description' => 'body (html)',
        'sku' => 'variant sku',
        'barcodes' => 'variant barcode',
        'barcode' => 'variant barcode',
        'price' => 'variant price',
        'inventory tracker' => 'variant inventory tracker',
        'inventory quantity' => 'variant inventory qty',
        'requires shipping' => 'variant requires shipping',
        'product image url' => 'image src',
    ];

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

        $header = array_map(function ($name) {
            $name = strtolower(trim((string) $name));

            return static::RENAMED[$name] ?? $name;
        }, array_shift($rows));

        if (!in_array('title', $header, true)) {
            $report['errors'][] = 'This does not look like a Shopify product export: no "Title" column';

            return $report;
        }

        // group the rows by handle, keeping the order they appear in
        $products = [];

        foreach ($rows as $index => $cells) {
            if (trim(implode('', array_map('strval', $cells))) === '') {
                continue;
            }

            $row = [];

            foreach ($header as $at => $name) {
                $row[$name] = trim((string) ($cells[$at] ?? ''));
            }

            // Shopify only asks for a handle on products with more than one row
            $handle = ($row['handle'] ?? '') !== '' ? $row['handle'] : ($row['title'] !== '' ? 'row-' . ($index + 2) : '');

            if ($handle === '') {
                $report['errors'][] = 'Row ' . ($index + 2) . ' has no title or handle and was skipped';

                continue;
            }

            $products[$handle][] = $row;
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
            $barcode = static::barcode($first['variant barcode'] ?? '');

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
     * Import customers from a Shopify "customers_export.csv".
     *
     * A row needs an email or a phone number, since that is how a customer
     * is recognised. Running the same file again makes no copies: the row
     * updates the customer with the same email, or the same phone number
     * when it has no email. A cell that is empty in the file leaves what
     * Shoply already has alone.
     *
     * @return array{created:int,updated:int,skipped:int,errors:array,rows:array}
     */
    public static function customers(string $csv, bool $dryRun = false): array
    {
        $report = ['created' => 0, 'updated' => 0, 'skipped' => 0, 'errors' => [], 'rows' => []];

        $rows = static::parse($csv);

        if (!$rows) {
            $report['errors'][] = 'The file is empty or is not a CSV';

            return $report;
        }

        $header = array_map(fn ($name) => strtolower(trim((string) $name)), array_shift($rows));

        if (!array_intersect(['email', 'phone'], $header) || !array_intersect(['first name', 'last name'], $header)) {
            $report['errors'][] = 'This does not look like a Shopify customer export: it needs "First Name" or "Last Name", and "Email" or "Phone"';

            return $report;
        }

        // customers this file has already added, so a preview counts a repeated row as an update
        $seen = [];

        foreach ($rows as $index => $cells) {
            if (trim(implode('', array_map('strval', $cells))) === '') {
                continue;
            }

            $row = [];

            foreach ($header as $at => $name) {
                $row[$name] = trim((string) ($cells[$at] ?? ''));
            }

            $email = strtolower($row['email'] ?? '');
            $phone = static::phone(($row['phone'] ?? '') !== '' ? $row['phone'] : ($row['default address phone'] ?? ''));

            if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $report['errors'][] = 'Row ' . ($index + 2) . ": \"$email\" is not an email address, so it was left out";
                $email = '';
            }

            if ($email === '' && $phone === '') {
                $report['skipped']++;
                $report['errors'][] = 'Row ' . ($index + 2) . ' has no email or phone number and was skipped';

                continue;
            }

            $name = trim(($row['first name'] ?? '') . ' ' . ($row['last name'] ?? ''));

            $data = array_filter([
                'name' => $name !== '' ? $name : (($row['default address company'] ?? '') ?: null),
                'email' => $email,
                'phone' => $phone,
                'address' => implode(', ', array_filter([
                    $row['default address address1'] ?? '',
                    $row['default address address2'] ?? '',
                    trim(($row['default address province code'] ?? '') . ' ' . ltrim($row['default address zip'] ?? '', "'")),
                ])),
                'city' => $row['default address city'] ?? '',
                'country' => $row['default address country code'] ?? '',
                'notes' => $row['note'] ?? '',
            ], fn ($value) => $value !== null && $value !== '');

            $key = $email !== '' ? "email:$email" : "phone:$phone";
            $existing = $email !== ''
                ? Customer::whereRaw('lower(email) = ?', [$email])->first()
                : Customer::where('phone', $phone)->first();

            $result = $existing || isset($seen[$key]) ? 'updated' : 'created';
            $seen[$key] = true;

            // a customer needs a name; the contact detail stands in for a missing one
            if (!$existing && empty($data['name'])) {
                $data['name'] = $email !== '' ? $email : $phone;
            }

            $report[$result]++;
            $report['rows'][] = ['name' => $data['name'] ?? $existing?->name, 'email' => $email ?: null, 'phone' => $phone ?: null, 'result' => $result];

            if ($dryRun) {
                continue;
            }

            if ($existing) {
                $existing->update($data);
            } else {
                Customer::create($data);
            }
        }

        return $report;
    }

    /**
     * Shopify puts an apostrophe in front of phone numbers so spreadsheets keep the plus sign
     */
    protected static function phone(string $phone): string
    {
        return trim(ltrim(trim($phone), "'"));
    }

    /**
     * The first code in a Barcodes cell. Shopify's newer files hold a list
     * such as "gtin:00012345678905; INTERNAL-123", with a type in front of
     * some codes and a backslash before any ; : or \ inside one.
     */
    protected static function barcode(string $cell): string
    {
        $cell = ltrim(trim($cell), "'");

        if ($cell === '') {
            return '';
        }

        $first = preg_split('/(?<!\\\\);/', $cell)[0];

        if (preg_match('/^[a-z0-9_]+(?<!\\\\):(.*)$/is', trim($first), $typed)) {
            $first = $typed[1];
        }

        return trim(preg_replace('/\\\\(.)/s', '$1', $first));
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
