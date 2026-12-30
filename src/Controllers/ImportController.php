<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Services\ShopifyExport;
use Leaf\Shop\Services\ShopifyImport;

class ImportController extends Controller
{
    /**
     * Import a Shopify products CSV, sent as a `file` upload. Send
     * dry_run=1 to see what would happen without saving anything.
     */
    public function shopify()
    {
        if ($denied = $this->authorize('products.write')) {
            return $denied;
        }

        if (($csv = $this->upload()) === null) {
            return $this->invalid(['file' => 'Choose a CSV file to import']);
        }

        $report = ShopifyImport::products($csv, $this->flag(request()->get('dry_run', false)));

        return response()->json($report, $report['errors'] && !$report['rows'] ? 422 : 200);
    }

    /**
     * Import a Shopify customers CSV, the same way
     */
    public function customers()
    {
        if ($denied = $this->authorize('orders.write')) {
            return $denied;
        }

        if (($csv = $this->upload()) === null) {
            return $this->invalid(['file' => 'Choose a CSV file to import']);
        }

        $report = ShopifyImport::customers($csv, $this->flag(request()->get('dry_run', false)));

        return response()->json($report, $report['errors'] && !$report['rows'] ? 422 : 200);
    }

    /**
     * Every product as a CSV in Shopify's product format, sent as a download.
     * Send ids=1,2,3 for only those.
     */
    public function export()
    {
        if ($denied = $this->authorize('products.read')) {
            return $denied;
        }

        $ids = array_values(array_filter(array_map('intval', explode(',', (string) request()->get('ids', false)))));

        $csv = ShopifyExport::products($ids);

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="products_export.csv"');
        header('Content-Length: ' . strlen($csv));
        header('Cache-Control: no-store');

        echo $csv;
        exit;
    }

    /**
     * The text of the uploaded file, or null when none came through
     */
    protected function upload(): ?string
    {
        $file = $_FILES['file'] ?? null;

        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            return null;
        }

        return (string) file_get_contents($file['tmp_name']);
    }
}
