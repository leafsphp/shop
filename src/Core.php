<?php

namespace Counter;

class Core
{
    public const VERSION = '0.1.0';

    protected static ?array $config = null;

    /**
     * Called by Leaf MVC after the app's own routes are loaded.
     * Mounts the admin, its API and the storefront API into the host app.
     */
    public static function setup(): void
    {
        app()->group(static::mount(), function () {
            $route = fn (string $handler) => [
                'namespace' => 'Counter\Controllers',
                'sitemap' => false,
                'lingo.no_locale_prefix' => true,
                $handler,
            ];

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

            app()->get('/api/customers', $route('CustomersController@index'));
            app()->get('/api/customers/{id}', $route('CustomersController@show'));

            // storefront API, public: what the host app's own pages build on
            app()->get('/storefront/products', $route('StorefrontController@products'));
            app()->get('/storefront/products/{id}', $route('StorefrontController@product'));
            app()->post('/storefront/orders', $route('StorefrontController@order'));
            app()->get('/storefront/orders/{id}', $route('StorefrontController@status'));
            app()->post('/storefront/checkout', $route('CheckoutController@start'));
            app()->get('/storefront/pay/{id}', $route('CheckoutController@pay'));
            app()->get('/storefront/callback', $route('CheckoutController@callback'));
            app()->post('/storefront/webhook', $route('CheckoutController@webhook'));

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
        ];
    }

    /**
     * Package settings: the defaults, overridden by the host's config/counter.php
     */
    public static function config(?string $key = null)
    {
        if (static::$config === null) {
            $host = function_exists('MvcConfig') ? (MvcConfig('counter') ?? []) : [];

            static::$config = array_merge([
                'path' => '/counter',
                'name' => _env('APP_NAME', 'Counter'),
                'currency' => 'USD',
                'guard' => null,
                'login' => '/auth/login',
                'uploads' => [],
                'payments' => [],
            ], $host);
        }

        return $key ? (static::$config[$key] ?? null) : static::$config;
    }

    /**
     * Where Counter is mounted in the host app
     */
    public static function mount(): string
    {
        return '/' . trim(static::config('path'), '/');
    }

    /**
     * May the current visitor use the admin?
     *
     * The host decides with a `guard` callable in config/counter.php. Without
     * one, a signed-in user (leafs/auth) is let in, and an app with no auth
     * at all is only open while it runs in debug mode.
     */
    public static function allowed(): bool
    {
        $guard = static::config('guard');

        if (is_callable($guard)) {
            return (bool) $guard();
        }

        if (function_exists('auth')) {
            return (bool) auth()->id();
        }

        return filter_var(_env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * Full URL to somewhere under Counter's mount path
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
