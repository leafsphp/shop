<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Models\Product;
use Leaf\Shop\Services\Barcode;

/**
 * A sheet of shelf labels to print: name, price and a barcode the till's
 * scanner reads. The barcode carries the product's barcode, or its SKU when
 * it has none, which are the same two codes the till looks up.
 *
 * /shop/labels?ids=1,2,3&copies=2
 */
class LabelsController extends Controller
{
    use PublicPage;

    public function index()
    {
        $this->authorize('products.read');

        $ids = array_filter(array_map('intval', explode(',', (string) request()->get('ids', false))));
        $copies = min(50, max(1, (int) (request()->get('copies', false) ?: 1)));

        $products = Product::where('status', 'active')
            ->when($ids, fn ($query) => $query->whereIn('id', $ids))
            ->orderBy('name')
            ->limit(300)
            ->get();

        $labels = '';
        $skipped = [];

        foreach ($products as $product) {
            $code = (string) ($product->barcode ?: $product->sku);

            if (!Barcode::supports($code)) {
                $skipped[] = $product->name;

                continue;
            }

            $label = '<div class="label"><p class="name">' . $this->e($product->name) . '</p>'
                . Barcode::svg($code)
                . '<p class="code">' . $this->e($code) . '</p>'
                . '<p class="price">' . $this->money($product->price, Core::config('currency')) . '</p></div>';

            $labels .= str_repeat($label, $copies);
        }

        $note = '';

        if ($skipped) {
            $names = $this->e(implode(', ', array_slice($skipped, 0, 8))) . (count($skipped) > 8 ? ' and ' . (count($skipped) - 8) . ' more' : '');
            $note = '<p class="note noprint">No label for ' . $names . '. Give ' . (count($skipped) === 1 ? 'it' : 'them') . ' a SKU or a barcode first.</p>';
        }

        if ($labels === '') {
            $body = '<h1>No labels to print</h1><p class="muted">A label needs a product with a SKU or a barcode.</p>' . $note;

            return response()->markup($this->wrap('Labels', $body));
        }

        $kept = $this->e(implode(',', $ids));

        $body = <<<HTML
            <form class="noprint bar" method="get">
                <button type="button" onclick="window.print()">Print labels</button>
                <input type="hidden" name="ids" value="$kept">
                <label>Copies of each <input type="number" name="copies" min="1" max="50" value="$copies" onchange="this.form.submit()"></label>
                <span class="muted">Each label is 50 by 30 mm. Print at 100% scale so the bars keep their width.</span>
            </form>
            $note
            <div class="sheet">$labels</div>
            HTML;

        $css = <<<CSS
            main { max-width: none; background: none; box-shadow: none; padding: 0; }
            .bar { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; margin-bottom: 1rem; }
            .bar input[type=number] { width: 4.5rem; padding: .5rem; border: 1px solid #c9c9c2; border-radius: .5rem; font: inherit; }
            .note { color: #8a4b00; }
            .sheet { display: flex; flex-wrap: wrap; gap: 2mm; }
            .label { width: 50mm; height: 30mm; padding: 1.5mm 2mm; background: #fff; border: 1px dashed #c9c9c2; display: flex; flex-direction: column; align-items: center; justify-content: space-between; overflow: hidden; break-inside: avoid; }
            .label p { margin: 0; line-height: 1.15; text-align: center; }
            .name { font-size: 8pt; font-weight: 600; width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .label svg { width: 100%; height: 11mm; }
            .code { font: 7pt ui-monospace, Menlo, monospace; letter-spacing: .04em; }
            .price { font-size: 10pt; font-weight: 700; }
            @page { margin: 6mm; }
            @media print { .label { border-color: transparent; } }
            CSS;

        return response()->markup($this->wrap('Labels', $body, $css));
    }
}
