# Shop

An ecommerce admin and API that installs into a Leaf MVC app. `Shop` is a working name.

```bash
composer require leafs/shop
php leaf shop:migrate
```

The admin is then live at `/shop` in your app. Leaf MVC mounts it for you, so there is nothing to add to your routes. After a package update, run `php leaf shop:migrate` again to bring the tables up to date.

## What is in it

- **Admin** at `/shop`: products, orders, customers. It ships pre-built in `dist/`, so the host app needs no Node tooling.
- **Admin API** at `/shop/api`: everything the admin does goes through it.
- **Storefront API** at `/shop/storefront`: public endpoints for listing products and placing an order from your own pages.
- **Tables** prefixed with `shop_`, so they never collide with tables your app already has.

## Settings

All optional. Create `config/shop.php` in your app:

```php
<?php

return [
    'path' => '/shop',          // where the admin and APIs are mounted
    'name' => 'My store',       // shown in the admin, defaults to APP_NAME
    'currency' => 'USD',
    'login' => '/auth/login',   // where a signed-out visitor is sent
    'guard' => fn () => auth()->user()?->is_admin, // who may use the admin
];
```

Without a `guard`, any signed-in user (leafs/auth) can use the admin. In an app with no auth installed, the admin is only open while `APP_DEBUG` is on.

## Reacting to orders

The package does not send emails or texts itself. It fires events and your app decides what to do:

```php
\Shop\Events::on('order.created', function ($order) {
    // notify the store owner
});

\Shop\Events::on('order.shipped', function ($order, $update) {
    // tell the customer
});
```

Events: `product.created`, `product.updated`, `order.created`, `order.paid`, `order.shipped`, `order.completed`, `order.cancelled`.

## Working on the admin

```bash
cd admin
npm install
npm run build
```

The build writes `dist/admin.js` and `dist/admin.css`, which are committed.
