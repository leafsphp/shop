<?php

namespace Leaf\Shop;

class Core
{
    public const VERSION = '0.5.3';

    protected static ?array $config = null;

    /**
     * Called by Leaf MVC after the app's own routes are loaded.
     * Mounts the admin, its API and the storefront API into the host app.
     */
    public static function setup(): void
    {
        // a payment provider has no CSRF token to send with its webhook
        if (class_exists('\Leaf\Anchor\CSRF')) {
            $except = \Leaf\Anchor\CSRF::config()['except'] ?? [];
            $open = [static::mount() . '/storefront/webhook', static::mount() . '/storefront/links/pay'];

            // a storefront on another origin has no session here to hold a token.
            // these two take no cookie and change nothing a visitor is signed in to
            if (static::config('cors')) {
                $open[] = static::mount() . '/storefront/orders';
                $open[] = static::mount() . '/storefront/checkout';
            }

            \Leaf\Anchor\CSRF::config(['except' => array_merge($except, $open)]);
        }

        // a new Leaf app answers "/" with its welcome page, and the app's routes
        // are matched before ours. A standalone store at the root is the home
        // page, so it answers first.
        if (static::config('standalone') && static::mount() === '') {
            app()->use(function () {
                $path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);

                if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && rtrim((string) $path, '/') === '') {
                    (new Controllers\AdminController())->index();
                    exit;
                }
            });
        }

        app()->group(static::mount() ?: '/', function () {
            $route = fn (string $handler) => [
                'namespace' => 'Leaf\Shop\Controllers',
                'sitemap' => false,
                'lingo.no_locale_prefix' => true,
                $handler,
            ];

            // standalone: Shoply is the whole app, so it signs its own staff in
            if (static::config('standalone')) {
                app()->get('/login', $route('AuthController@page'));
                app()->post('/login', $route('AuthController@login'));
                app()->post('/logout', $route('AuthController@logout'));
                app()->get('/setup', $route('AuthController@setup'));
                app()->post('/setup', $route('AuthController@create'));
            }

            // a storefront on another origin asks before it posts
            if (static::config('cors')) {
                app()->match('OPTIONS', '/storefront/{path:.*}', $route('StorefrontController@preflight'));
            }

            // admin API, behind the guard
            app()->get('/api/meta', $route('MetaController@index'));

            app()->get('/api/products', $route('ProductsController@index'));
            app()->post('/api/products', $route('ProductsController@store'));
            app()->get('/api/products/{id}', $route('ProductsController@show'));
            app()->post('/api/products/{id}', $route('ProductsController@update'));
            app()->delete('/api/products/{id}', $route('ProductsController@destroy'));
            app()->post('/api/products/{id}/unarchive', $route('ProductsController@unarchive'));
            app()->get('/api/categories', $route('ProductsController@categories'));

            app()->get('/api/orders', $route('OrdersController@index'));
            app()->post('/api/orders', $route('OrdersController@store'));
            app()->get('/api/orders/{id}', $route('OrdersController@show'));
            app()->post('/api/orders/{id}/paid', $route('OrdersController@paid'));
            app()->post('/api/orders/{id}/payment-link', $route('OrdersController@paymentLink'));
            app()->post('/api/orders/{id}/shipping', $route('OrdersController@shipping'));
            app()->post('/api/orders/{id}/complete', $route('OrdersController@complete'));
            app()->post('/api/orders/{id}/cancel', $route('OrdersController@cancel'));
            app()->post('/api/orders/{id}/comments', $route('OrdersController@comment'));

            app()->get('/api/customers', $route('CustomersController@index'));
            app()->get('/api/customers/{id}', $route('CustomersController@show'));
            app()->post('/api/customers/{id}/message', $route('MessagesController@send'));
            app()->get('/api/messages', $route('MessagesController@index'));

            // delivery areas and their fees
            app()->get('/api/delivery-zones', $route('DeliveryZonesController@index'));
            app()->post('/api/delivery-zones', $route('DeliveryZonesController@store'));
            app()->post('/api/delivery-zones/{id}', $route('DeliveryZonesController@update'));
            app()->delete('/api/delivery-zones/{id}', $route('DeliveryZonesController@destroy'));

            // storefront API, public: what the host app's own pages build on
            app()->get('/storefront/products', $route('StorefrontController@products'));
            app()->get('/storefront/products/{id}', $route('StorefrontController@product'));
            app()->get('/storefront/delivery', $route('StorefrontController@delivery'));
            app()->post('/storefront/orders', $route('StorefrontController@order'));
            app()->get('/storefront/orders/{id}', $route('StorefrontController@status'));
            app()->post('/storefront/checkout', $route('CheckoutController@start'));
            app()->get('/storefront/pay/{id}', $route('CheckoutController@pay'));
            app()->get('/storefront/callback', $route('CheckoutController@callback'));
            app()->post('/storefront/webhook', $route('CheckoutController@webhook'));

            // staff and roles
            app()->get('/api/inventory', $route('InventoryController@index'));
            app()->get('/api/products/{id}/inventory', $route('InventoryController@history'));
            app()->post('/api/products/{id}/inventory', $route('InventoryController@adjust'));
            app()->get('/api/roles', $route('RolesController@index'));
            app()->post('/api/roles', $route('RolesController@store'));
            app()->post('/api/roles/{id}', $route('RolesController@update'));
            app()->delete('/api/roles/{id}', $route('RolesController@destroy'));
            app()->get('/api/staff', $route('StaffController@index'));
            app()->post('/api/staff', $route('StaffController@store'));
            app()->post('/api/staff/{id}', $route('StaffController@update'));
            app()->delete('/api/staff/{id}', $route('StaffController@destroy'));

            // import
            app()->post('/api/import/shopify', $route('ImportController@shopify'));
            app()->post('/api/import/shopify/customers', $route('ImportController@customers'));
            app()->get('/api/export/shopify', $route('ImportController@export'));

            // invoices
            app()->get('/api/invoices', $route('InvoicesController@index'));
            app()->post('/api/invoices', $route('InvoicesController@store'));
            app()->get('/api/invoices/{id}', $route('InvoicesController@show'));
            app()->post('/api/invoices/{id}/paid', $route('InvoicesController@paid'));
            app()->get('/invoice/{token}', $route('InvoicePageController@show'));

            // point of sale
            app()->get('/api/pos/lookup', $route('PosController@lookup'));
            app()->get('/api/pos/search', $route('PosController@search'));
            app()->post('/api/pos/sale', $route('PosController@sale'));

            // payment links: managed in the admin, paid on a hosted page
            app()->get('/api/payment-links', $route('PaymentLinksController@index'));
            app()->post('/api/payment-links', $route('PaymentLinksController@store'));
            app()->post('/api/payment-links/{id}', $route('PaymentLinksController@update'));
            app()->delete('/api/payment-links/{id}', $route('PaymentLinksController@destroy'));
            app()->get('/pay/{token}', $route('LinkPayController@show'));
            app()->post('/storefront/links/pay', $route('LinkPayController@pay'));

            // hosted pages: a receipt to print, an order to follow, shelf labels
            app()->get('/receipt/{token}', $route('ReceiptPageController@show'));
            app()->get('/track/{token}', $route('TrackPageController@show'));
            app()->get('/labels', $route('LabelsController@index'));
            app()->get('/orders/print', $route('OrderSheetController@index'));

            // the admin's own files. Not under /assets, which at the root is
            // where the app keeps its own built files
            app()->get('/shoply/{file}', $route('AdminController@asset'));
            app()->get('/assets/{file}', $route('AdminController@asset'));
            app()->get('/', $route('AdminController@index'));
        });
    }

    /**
     * Console commands, registered by Leaf MVC
     */
    public static function commands(): array
    {
        return [
            Commands\MigrateCommand::class,
            Commands\OwnerCommand::class,
            Commands\WebhooksRetryCommand::class,
        ];
    }

    /**
     * Package settings: the defaults, overridden by the host's config/shop.php
     */
    public static function config(?string $key = null)
    {
        if (static::$config === null) {
            $host = function_exists('MvcConfig') ? (MvcConfig('shop') ?? []) : [];

            $standalone = !empty($host['standalone']);

            static::$config = array_merge([
                'standalone' => false,
                // standalone has no host pages to share the app with, so it takes the root
                'path' => $standalone ? '/' : '/shop',
                'cors' => [],
                'store_url' => null,
                'name' => _env('APP_NAME', 'Shoply'),
                'currency' => 'USD',
                'guard' => null,
                'login' => $standalone ? rtrim('/' . trim((string) ($host['path'] ?? ''), '/'), '/') . '/login' : '/auth/login',
                'uploads' => [],
                'payments' => [],
                'webhooks' => [],
                'notifications' => [],
                'sms' => [],
                'invoice_prefix' => 'INV-',
            ], $host);
        }

        return $key ? (static::$config[$key] ?? null) : static::$config;
    }

    /**
     * Where the shop is mounted in the host app
     */
    public static function mount(): string
    {
        $path = trim((string) static::config('path'), '/');

        // at the root there is nothing to put in front of a route
        return $path === '' ? '' : "/$path";
    }

    /**
     * Let a storefront on another origin call the public API. The origins
     * come from `cors` in config/shop.php: a list, or '*' for any.
     */
    public static function cors(): void
    {
        $allowed = (array) static::config('cors');
        $origin = rtrim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''), '/');

        if (!$allowed || $origin === '') {
            return;
        }

        if (in_array('*', $allowed, true)) {
            header('Access-Control-Allow-Origin: *');
        } elseif (in_array($origin, array_map(fn ($one) => rtrim((string) $one, '/'), $allowed), true)) {
            // only ever an origin from the list, so nothing typed by a visitor reaches a header
            header("Access-Control-Allow-Origin: $origin");
            header('Vary: Origin');
        } else {
            return;
        }

        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Accept');
        header('Access-Control-Max-Age: 600');
    }

    /**
     * May the current visitor use the admin?
     *
     * The host decides with a `guard` callable in config/shop.php. Without
     * one the admin is locked for everybody, signed in or not. The only
     * exception is debug mode, so a new install can be set up locally.
     */
    public static function allowed(): bool
    {
        if (static::config('standalone')) {
            return Auth::check();
        }

        if (static::guarded()) {
            return (bool) static::config('guard')();
        }

        return static::unguarded();
    }

    /**
     * Has the host said who may use the admin?
     */
    public static function guarded(): bool
    {
        // standalone guards itself with its own sign-in
        return static::config('standalone') || is_callable(static::config('guard'));
    }

    /**
     * No guard, and the app is in debug mode: the admin is open to anyone
     */
    public static function unguarded(): bool
    {
        return !static::guarded() && filter_var(_env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * Full URL to somewhere under the shop's mount path
     */
    public static function url(string $relative = ''): string
    {
        $origin = rtrim(static::config('url') ?? request()->getUrl(), '/');

        return $origin . static::mount() . '/' . ltrim($relative, '/');
    }

    public static function path(string $relative = ''): string
    {
        return dirname(__DIR__) . ($relative ? DIRECTORY_SEPARATOR . $relative : '');
    }
}
