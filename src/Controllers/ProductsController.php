<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Events;
use Leaf\Shop\Permissions;
use Leaf\Shop\Models\Category;
use Leaf\Shop\Models\Order;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Inventory;
use Leaf\Shop\Services\Uploads;

class ProductsController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('products.read')) {
            return $denied;
        }

        $status = request()->get('status');
        $search = request()->get('q', false);

        $products = Product::with('categories')
            ->withSum(['orderItems as units_sold' => fn ($query) => $query->whereHas(
                'order',
                fn ($order) => $order->whereIn('status', ['paid', 'completed'])
            )], 'quantity')
            ->when($status, fn ($query) => $query->where('status', $status))
            ->when($search, fn ($query) => $query->where(fn ($match) => $match
                ->where('name', 'like', "%$search%")
                ->orWhere('sku', 'like', "%$search%")
                ->orWhere('barcode', $search)))
            ->latest()
            ->get();

        return response()->json($products);
    }

    public function show($id)
    {
        if ($denied = $this->authorize('products.read')) {
            return $denied;
        }

        $product = Product::with('categories')
            ->withSum(['orderItems as units_sold' => fn ($query) => $query->whereHas(
                'order',
                fn ($order) => $order->whereIn('status', ['paid', 'completed'])
            )], 'quantity')
            ->find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        // who bought it is order data: seeing products is not enough to see that
        $orders = Permissions::can('orders.read')
            ? Order::with('customer')
                ->whereHas('items', fn ($query) => $query->where('product_id', $product->id))
                ->latest()
                ->limit(10)
                ->get()
            : [];

        return response()->json([
            'product' => $product,
            'orders' => $orders,
        ]);
    }

    public function store()
    {
        if ($denied = $this->authorize('products.write')) {
            return $denied;
        }

        $data = $this->fields();

        if ($data['stock'] > 0 && ($denied = $this->authorize('inventory.adjust'))) {
            return $denied;
        }

        if ($errors = $this->check($data)) {
            return $this->invalid($errors);
        }

        $data['images'] = Uploads::images('images');

        // stock only ever moves through the ledger, so a starting level is a restock
        $opening = (int) ($data['stock'] ?? 0);
        $data['stock'] = 0;
        $data['committed'] = 0;

        $product = Product::create($data);
        $this->syncCategories($product);

        if ($opening > 0) {
            Inventory::record($product, 'manual_restock', ['available' => $opening], ['note' => 'Starting stock']);
        }

        Events::fire('product.created', $product);

        return response()->json($product->load('categories'), 201);
    }

    public function update($id)
    {
        if ($denied = $this->authorize('products.write', 'inventory.adjust')) {
            return $denied;
        }

        $product = Product::find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        // only what was sent changes, the rest of the product stays as it is
        $data = array_intersect_key($this->fields(), (array) request()->body(false));

        // someone who can restock but not edit products may only move the stock level
        if (!Permissions::can('products.write')) {
            if (!isset($data['stock'])) {
                return $this->authorize('products.write');
            }

            Inventory::set($product, (int) $data['stock']);

            Events::fire('product.updated', $product);

            return response()->json($product->load('categories'));
        }

        if (isset($data['stock']) && (int) $data['stock'] !== (int) $product->stock && ($denied = $this->authorize('inventory.adjust'))) {
            return $denied;
        }
        $errors = $this->check($data + ['name' => $product->name, 'price' => $product->price, 'price_tiers' => $product->price_tiers ?? []], $product->id);

        if ($errors) {
            return $this->invalid($errors);
        }

        // the form sends back the images it kept, then any new ones
        $existing = request()->get('existing_images', false);
        $kept = $existing === null
            ? ($product->images ?? [])
            : array_values(array_intersect($product->images ?? [], $this->listing($existing)));

        $data['images'] = array_merge($kept, Uploads::images('images'));

        $stock = $data['stock'] ?? null;
        unset($data['stock']);

        $product->update($data);
        $this->syncCategories($product);

        if ($stock !== null && $product->track_stock) {
            Inventory::set($product, (int) $stock);
        }

        Events::fire('product.updated', $product);

        return response()->json($product->load('categories'));
    }

    /**
     * A product that has been sold stays on old orders, so it is archived.
     * One that never sold is removed for good.
     */
    public function destroy($id)
    {
        if ($denied = $this->authorize('products.write')) {
            return $denied;
        }

        $product = Product::find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        if ($product->orderItems()->exists()) {
            $product->update(['status' => 'archived']);

            return response()->json(['archived' => true, 'product' => $product]);
        }

        $product->categories()->detach();
        $product->delete();

        return response()->json(['deleted' => true]);
    }

    public function unarchive($id)
    {
        if ($denied = $this->authorize('products.write')) {
            return $denied;
        }

        $product = Product::find($id);

        if (!$product) {
            return $this->notFound('Product');
        }

        $product->update(['status' => 'active']);

        return response()->json($product);
    }

    public function categories()
    {
        if ($denied = $this->authorize('products.read')) {
            return $denied;
        }

        return response()->json(Category::withCount('products')->orderBy('title')->get());
    }

    protected function fields(): array
    {
        $input = request()->get([
            'name',
            'sku',
            'barcode',
            'description',
            'price',
            'price_tiers',
            'track_stock',
            'stock',
            'physical',
            'is_featured',
        ], false);

        return [
            'name' => trim((string) ($input['name'] ?? '')),
            'sku' => trim((string) ($input['sku'] ?? '')) ?: null,
            'barcode' => trim((string) ($input['barcode'] ?? '')) ?: null,
            'description' => $input['description'] ?? null,
            'price' => $input['price'] ?? null,
            'price_tiers' => Product::tiers($input['price_tiers'] ?? null),
            'track_stock' => $this->flag($input['track_stock'] ?? null),
            'stock' => max(0, (int) ($input['stock'] ?? 0)),
            'physical' => $this->flag($input['physical'] ?? null, true),
            'is_featured' => $this->flag($input['is_featured'] ?? null),
        ];
    }

    protected function check(array $data, ?int $ignore = null): array
    {
        $errors = [];

        foreach (['sku' => 'SKU', 'barcode' => 'Barcode'] as $column => $label) {
            if (!empty($data[$column]) && Product::where($column, $data[$column])->when($ignore, fn ($query) => $query->where('id', '!=', $ignore))->exists()) {
                $errors[$column] = "Another product already uses this $label";
            }
        }

        if ($data['name'] === '') {
            $errors['name'] = 'Give the product a name';
        }

        if (!is_numeric($data['price']) || $data['price'] < 0) {
            $errors['price'] = 'Enter a price of zero or more';
        }

        $seen = [];

        foreach ($data['price_tiers'] ?? [] as $tier) {
            if ($tier['min'] < 2) {
                $errors['price_tiers'] = 'A quantity price starts at 2 or more';
            } elseif (isset($seen[$tier['min']])) {
                $errors['price_tiers'] = "Two quantity prices start at {$tier['min']}";
            } elseif ($tier['price'] < 0 || (is_numeric($data['price']) && $tier['price'] >= $data['price'])) {
                $errors['price_tiers'] = 'A quantity price has to be lower than the regular price';
            }

            $seen[$tier['min']] = true;
        }

        return $errors;
    }

    /**
     * Categories arrive as a list of titles. New titles become categories.
     */
    protected function syncCategories(Product $product): void
    {
        $sent = request()->get('categories', false);

        if ($sent === null) {
            return;
        }

        $ids = [];

        foreach ($this->listing($sent) as $title) {
            $title = trim((string) $title);

            if ($title !== '') {
                $ids[] = Category::firstOrCreate(['title' => $title])->id;
            }
        }

        $product->categories()->sync($ids);
    }
}
