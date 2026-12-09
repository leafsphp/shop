<?php

namespace Counter\Services;

use Counter\Core;

/**
 * Product images. They are written into the host app's public folder so the
 * web server hands them out directly.
 */
class Uploads
{
    protected const EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];

    /**
     * Store every image sent under a form field and return their URLs
     */
    public static function images(string $field): array
    {
        $files = $_FILES[$field] ?? null;

        if (!$files) {
            return [];
        }

        $names = (array) $files['name'];
        $temps = (array) $files['tmp_name'];
        $errors = (array) $files['error'];

        $config = Core::config('uploads');
        $directory = rtrim($config['directory'] ?? (dirname($_SERVER['SCRIPT_FILENAME']) . '/uploads/counter'), '/');
        $baseUrl = rtrim($config['url'] ?? '/uploads/counter', '/');

        if (!is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $urls = [];

        foreach ($names as $index => $name) {
            $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));

            if ($errors[$index] !== UPLOAD_ERR_OK || !in_array($extension, static::EXTENSIONS)) {
                continue;
            }

            // an image by name only is not enough
            if ($extension !== 'avif' && @getimagesize($temps[$index]) === false) {
                continue;
            }

            $fileName = bin2hex(random_bytes(12)) . ".$extension";

            if (move_uploaded_file($temps[$index], "$directory/$fileName")) {
                $urls[] = "$baseUrl/$fileName";
            }
        }

        return $urls;
    }
}
