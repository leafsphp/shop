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
        if (!Core::guarded() && !Core::unguarded()) {
            return response()->markup($this->locked(), 403);
        }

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
        // what the Sign out button sends back, in standalone mode
        $token = Core::config('standalone') ? htmlspecialchars(\Leaf\Shop\Auth::token(), ENT_QUOTES, 'UTF-8') : '';

        return response()->markup(<<<HTML
        <!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>$name admin</title>
            <link rel="stylesheet" href="$base/shoply/admin.css?v=$version">
        </head>
        <body>
            <div id="shop-admin" data-base="$base" data-csrf="$csrf" data-token="$token"></div>
            <script type="module" src="$base/shoply/admin.js?v=$version"></script>
        </body>
        </html>
        HTML);
    }

    /**
     * What a visitor sees when the host has not set a guard yet
     */
    protected function locked(): string
    {
        return <<<'HTML'
        <!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="robots" content="noindex">
            <title>Admin locked</title>
            <style>
                body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0b0b; color: #f6f6f6; font: 16px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
                main { max-width: 560px; padding: 32px 24px; }
                h1 { margin: 0 0 12px; font-size: 28px; letter-spacing: -0.02em; }
                p { margin: 0 0 16px; color: #c7c7c7; }
                pre { margin: 0 0 16px; padding: 18px 20px; overflow-x: auto; border-radius: 14px; background: #1c1c1c; color: #f6f6f6; font: 13.5px/1.7 ui-monospace, "SF Mono", Menlo, monospace; }
                code { font: inherit; color: #ffaa49; }
            </style>
        </head>
        <body>
            <main>
                <h1>This admin is locked</h1>
                <p>Shoply does not know who is allowed to manage this store yet, so nobody can open the admin.</p>
                <p>If this is your app, add a <code>guard</code> to <code>config/shop.php</code> that returns true for the people who may use it:</p>
        <pre>&lt;?php

        return [
            'guard' =&gt; function () {
                $user = auth()-&gt;user();

                return $user?-&gt;is_admin === true;
            },
        ];</pre>
                <p>The storefront API is not affected.</p>
            </main>
        </body>
        </html>
        HTML;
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
