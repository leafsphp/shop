<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;

class AdminController
{
    protected const TYPES = [
        'js' => 'application/javascript',
        'css' => 'text/css',
        'svg' => 'image/svg+xml',
        'woff2' => 'font/woff2',
    ];

    /**
     * The admin shell. The pre-built app takes over from here.
     */
    public function index()
    {
        if (!Core::allowed()) {
            return response()->redirect(Core::config('login'));
        }

        $base = Core::mount();
        // the build time, so a rebuilt admin is never served from the browser cache
        $version = Core::VERSION . '.' . (int) @filemtime(Core::path('dist/admin.js'));
        $name = htmlspecialchars(Core::config('name'), ENT_QUOTES, 'UTF-8');
        $csrf = class_exists('\Leaf\Anchor\CSRF')
            ? htmlspecialchars((string) \Leaf\Anchor\CSRF::token(), ENT_QUOTES, 'UTF-8')
            : '';

        return response()->markup(<<<HTML
        <!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>$name admin</title>
            <link rel="stylesheet" href="$base/assets/admin.css?v=$version">
        </head>
        <body>
            <div id="shop-admin" data-base="$base" data-csrf="$csrf"></div>
            <script type="module" src="$base/assets/admin.js?v=$version"></script>
        </body>
        </html>
        HTML);
    }

    /**
     * Serve a pre-built admin file straight from the package
     */
    public function asset($file)
    {
        $extension = pathinfo($file, PATHINFO_EXTENSION);
        $path = Core::path('dist' . DIRECTORY_SEPARATOR . basename($file));

        if (!isset(static::TYPES[$extension]) || !is_file($path)) {
            return response()->json(['error' => 'Not found'], 404);
        }

        header('Content-Type: ' . static::TYPES[$extension]);
        header('Cache-Control: public, max-age=31536000, immutable');
        readfile($path);
    }
}
