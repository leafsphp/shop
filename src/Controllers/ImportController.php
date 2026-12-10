<?php

namespace Leaf\Shop\Controllers;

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

        $file = $_FILES['file'] ?? null;

        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            return $this->invalid(['file' => 'Choose a CSV file to import']);
        }

        $report = ShopifyImport::products(
            (string) file_get_contents($file['tmp_name']),
            $this->flag(request()->get('dry_run', false))
        );

        return response()->json($report, $report['errors'] && !$report['rows'] ? 422 : 200);
    }
}
