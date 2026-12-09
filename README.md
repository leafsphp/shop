# Counter

An ecommerce admin and API that installs into a Leaf MVC app.

```bash
composer require leafs/counter
php leaf counter:migrate
```

The admin is then live at `/counter` in your app. Leaf MVC mounts it for you, so there is nothing to add to your routes. After a package update, run `php leaf counter:migrate` again to bring the tables up to date.

## What is in it

- **Admin** at `/counter`: products, orders, customers. It ships pre-built in `dist/`, so the host app needs no Node tooling.
- **Admin API** at `/counter/api`: everything the admin does goes through it.
- **Storefront API** at `/counter/storefront`: public endpoints for listing products and placing an order from your own pages.
- **Tables** prefixed with `counter_`, so they never collide with tables your app already has.

## Settings

All optional. Create `config/counter.php` in your app:

```php
<?php

return [
    'path' => '/counter',          // where the admin and APIs are mounted
    'name' => 'My store',       // shown in the admin, defaults to APP_NAME
    'currency' => 'USD',
    'login' => '/auth/login',   // where a signed-out visitor is sent
    'guard' => fn () => auth()->user()?->is_admin, // who may use the admin
];
```

Without a `guard`, any signed-in user (leafs/auth) can use the admin. In an app with no auth installed, the admin is only open while `APP_DEBUG` is on.

## Taking payments

Payments run through `leafs/billing`, so the package holds no keys of its own. Install billing and a provider, then set the provider's keys in your `.env` as the billing docs describe:

```bash
composer require leafs/billing leafs/stripe
```

- `POST /counter/storefront/checkout` places an order and returns a `url` to send the customer to. Pass a `return_url` and the customer lands back on your page with `order`, `token` and `status` in the query string.
- `GET /counter/storefront/orders/{id}?token=...` lets that page show the order.
- Point your provider's webhook at `/counter/storefront/webhook` so an order is still marked paid when the customer closes the tab early.
- In the admin, a pending order has a payment link you can copy and send to the customer.

Without billing installed, orders can still be placed and marked as paid by hand.

## Reacting to orders

The package does not send emails or texts itself. It fires events and your app decides what to do:

```php
\Counter\Events::on('order.created', function ($order) {
    // notify the store owner
});

\Counter\Events::on('order.shipped', function ($order, $update) {
    // tell the customer
});
```

Events: `product.created`, `product.updated`, `order.created`, `order.paid`, `order.shipped`, `order.completed`, `order.cancelled`, `order.failed`.

## Working on the admin

```bash
cd admin
npm install
npm run build
```

The build writes `dist/admin.js` and `dist/admin.css`, which are committed.
