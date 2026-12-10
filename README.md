<!-- markdownlint-disable no-inline-html -->
<p align="center">
  <br><br>
  <img src="https://raw.githubusercontent.com/leafsphp/shop/main/art/logo.svg" height="100" alt="Shoply"/>
  <br>
</p>

<h1 align="center">Shoply (Beta)</h1>

<p align="center">
  <a href="https://packagist.org/packages/leafs/shop"
    ><img
      src="https://poser.pugx.org/leafs/shop/v/stable"
      alt="Latest Stable Version"
  /></a>
  <a href="https://packagist.org/packages/leafs/shop"
    ><img
      src="https://poser.pugx.org/leafs/shop/downloads"
      alt="Total Downloads"
  /></a>
  <a href="https://packagist.org/packages/leafs/shop"
    ><img
      src="https://poser.pugx.org/leafs/shop/license"
      alt="License"
  /></a>
</p>
<br />
<br />

Shoply is an ecommerce package for Leaf MVC. It adds products, orders, customers and payments to the app you already have, with a finished admin for whoever runs the store. You build the shop pages your customers see, and Shoply runs everything behind them.

<p align="center">
  <img src="https://raw.githubusercontent.com/leafsphp/shop/main/art/admin.jpg" alt="The Shoply admin home: sales, products sold and recent orders" width="100%"/>
</p>

## Setting up

Install the package, then create its tables:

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

## Based on Selll

Shoply is based on [Selll](https://github.com/selllhq/selll), an online store platform built on Leaf and in development since 2025. Selll's product, order, customer and checkout code was carried over and repackaged here, so any Leaf MVC app can install it as a package.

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

The admin is locked until you set a `guard`. Without one, nobody can open it, signed in or not, and the admin API refuses every request. The one exception is debug mode (`APP_DEBUG` on), where the admin opens for local setup and shows a warning that it is open to anyone. The storefront API is public either way.

## Taking payments

Payments run through `leafs/billing`, so the package holds no keys of its own. Install billing and a provider, then set the provider's keys in your `.env` as the billing docs describe:

```bash
composer require leafs/billing leafs/stripe
```

- `POST /shop/storefront/checkout` places an order and returns a `url` to send the customer to. Pass a `return_url` and the customer lands back on your page with `order`, `token` and `status` in the query string.
- `GET /shop/storefront/orders/{id}?token=...` lets that page show the order.
- Point your provider's webhook at `/shop/storefront/webhook` so an order is still marked paid when the customer closes the tab early. Shoply exempts this route from CSRF checks for you.
- If your app has CSRF protection on, your own pages must send the token with `POST` requests to the storefront API, for example in an `X-CSRF-TOKEN` header.
- In the admin, a pending order has a payment link you can copy and send to the customer.

Without billing installed, orders can still be placed and marked as paid by hand.

## Reacting to orders

The package does not send emails or texts itself. It fires events and your app decides what to do:

```php
\Leaf\Shop\Events::on('order.created', function ($order) {
    // notify the store owner
});

\Leaf\Shop\Events::on('order.shipped', function ($order, $update) {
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

## Documentation

The full guide lives in the Leaf docs: [leafphp.dev/docs/utils/shop](https://leafphp.dev/docs/utils/shop).

## Shoply Studio

Shoply is free and MIT licensed, and it will stay that way. Shoply Studio is a hosted admin for people who run several stores. It is not out yet.

## Stay in touch

- [Twitter](https://twitter.com/leafphp)
- [Join the forum](https://github.com/leafsphp/leaf/discussions/37)
- [Chat on Discord](https://discord.com/invite/Pkrm9NJPE3)
