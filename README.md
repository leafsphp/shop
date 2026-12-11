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

## Staff and roles

The `guard` decides who gets into the admin. Roles decide what they can do once they are in. Open Team in the admin to add staff and edit roles.

A role is a set of permissions:

| Permission | Lets them |
| --- | --- |
| `products.read` | see products and categories |
| `products.write` | create, edit, archive and import products |
| `inventory.adjust` | change stock levels |
| `orders.read` | see orders, customers and payment links |
| `orders.write` | create orders, take payment, ship and complete them |
| `pos.sell` | use the point of sale |
| `refunds` | cancel an order that was already paid |
| `finance.read` | see invoices and revenue |
| `settings` | change store settings |
| `staff.manage` | manage staff and roles |
| `webhooks` | manage outgoing webhooks |

Shoply creates five roles for you: owner (everything, cannot be edited), manager, cashier, inventory and finance. Change them, or make your own.

- Each person on the team has the `user_id` your app's sign-in gives them. Shoply asks Leaf Auth (`auth()->id()`), or the `user` callable in `config/shop.php` if you set one.
- A store with no staff yet treats everyone the guard lets in as an owner, so nothing breaks when you upgrade. Add yourself as an owner first, then the rest of your team. After that, a signed-in person who is not on the team is refused.
- Routes check permissions on the server and answer 403 when the role does not allow the request. The admin also hides buttons and pages the role cannot use.
- Someone with `inventory.adjust` but not `products.write` can change a product's stock and nothing else.
- The store always keeps at least one owner. A role that still has people on it cannot be deleted.
- `settings` and `webhooks` are reserved for the settings and webhook screens, which do not exist in the admin yet.
- From your own code: `\Leaf\Shop\Permissions::can('refunds')`.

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
    'user' => fn () => auth()->id(),            // optional, who is signed in (see Staff and roles)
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

## SKUs, barcodes and payment links

Every product can carry a `sku` and a `barcode`. Both are optional and unique: saving a second product with the same value is refused with a field error. The product list search matches the name, the SKU and the barcode, so a typed SKU finds the product straight away.

A payment link is a page you can share by message or print on a card, for a deposit, a custom job or a single product. Make one under Payment links in the admin, choose a fixed amount or a product (with a quantity), and copy the link. The customer opens `/shop/pay/{token}`, enters a name and email, and is sent to the payment page of your billing provider. Paying records an ordinary order with `source` set to `payment_link`, so stock, webhooks and the Orders screen all treat it like any other sale.

- A link can be paused and reopened. A single-use link closes itself after its first payment.
- A product link follows the product's current price. A link for an amount keeps that amount.
- Links need `leafs/billing` and a provider, the same as checkout. Without them the page says online payment is not set up.
- `POST /shop/storefront/links/pay` is the public call behind the page and is exempt from CSRF checks, like the payment webhook.
- Creating a link fires `payment_link.created` for listeners and outgoing webhooks.
- Run `php leaf shop:migrate` after updating. It adds the SKU and barcode columns and the payment links table.

## Point of sale

Open Point of sale in the admin to sell at the counter. Click the scan box and scan a barcode with any USB or Bluetooth scanner (they type the code and press Enter), or type a SKU. Each scan adds one to the cart, and the same code again adds another. On phones and tablets with a browser that supports `BarcodeDetector`, a Scan with camera button also appears.

When the cart is right, choose how the customer paid: cash, card terminal or transfer. Shoply never marks a counter sale as paid on its own, because it cannot see your till or terminal. Picking the method is what records the payment and fires `order.paid`.

- Sales do not need a customer. They are filed under a single Walk-in customer, and `source` is `pos`.
- Stock is checked the same way as online checkout, so you cannot sell more than you have.
- The method is saved on the order (`payment_provider` is `cash`, `terminal` or `transfer`).
- From your own code: `GET /shop/api/pos/lookup?code=`, `POST /shop/api/pos/sale` with `items`, then `POST /shop/api/orders/{id}/paid` with `method`.

## Email notifications

Install `leafs/mail` (`composer require leafs/mail`) and configure it as you would for any Leaf app. Shoply then emails the customer when an order is paid, shipped and cancelled, with the items and total in each. Walk-in counter sales have no email address, so nothing is sent for them.

```php
// config/shop.php
return [
    'notifications' => [
        'admin' => 'orders@yourstore.com', // also email the owner when an order is paid
        'events' => ['order.paid', 'order.shipped', 'order.cancelled'],
        'templates' => [
            'order.paid' => fn ($order) => ['Thanks for your order', '<p>We will pack it today.</p>'],
        ],
    ],
];
```

- Set `'enabled' => false` to turn emails off.
- A template is a callable that receives the order (and the shipping update for `order.shipped`) and returns `[subject, html]`.
- `'transport' => fn (array $mail) => ...` hands each email (`subject`, `body`, `recipientEmail`, `recipientName`) to your own code instead of leafs/mail, for a transactional provider or for testing.
- Mail errors never fail the order. They are collected in `Leaf\Shop\Notifications::$errors`.

## Invoices

Open an order and press Invoice to issue one, or use Invoices in the admin to write one for a job that has no order. Each invoice gets a number (`INV-0001`, set the prefix with `invoice_prefix` in `config/shop.php`) and a hosted page at `/shop/invoice/{token}`. The link is unguessable, so you can send it to the customer. The page prints cleanly: Print or save as PDF in the browser gives a PDF copy.

An invoice is a snapshot. The lines and total are copied when it is issued, so changing a product price later never rewrites an invoice the customer already has. Asking for the invoice of the same order again returns the one that exists.

- When an order is paid, its invoice flips to paid. Invoices without an order are marked paid by hand.
- If the invoice belongs to an unpaid order and online payments are set up, the page shows a Pay online button.
- Events `invoice.created` and `invoice.paid` reach listeners and outgoing webhooks.
- From your own code: `POST /shop/api/invoices` with `order_id`, or with `customer_name` and `items` (`name`, `quantity`, `amount`) for an ad hoc one; `POST /shop/api/invoices/{id}/paid`.

## Importing from Shopify

In Shopify, open Products, choose Export, and download the products CSV. In the Shoply admin, open Products, press Import from Shopify, choose the file and press Preview to see what will happen, then Import.

Shoply reads title, description (HTML turned into text), type as category, SKU, barcode, price, inventory quantity (when Shopify tracked it), shipping flag, images (by URL) and status. Draft and archived products come in archived.

- Shoply has no product variants yet. Shopify writes one row per variant, so only the first variant of each product is imported, and the report says how many extra variants were skipped.
- Images are kept as the URLs Shopify gave, they are not downloaded. Keep the Shopify files available until you re-upload them.
- Running the same file again is safe. A row updates the product with the same SKU, or the same name when it has no SKU, instead of creating a copy.
- If a SKU or barcode already belongs to a different product, the product is imported with that field left empty and the report says so.
- From your own code: `POST /shop/api/import/shopify` with a `file` upload, and `dry_run=1` to preview.

## Inventory history

Every change to a tracked product's stock is a row in a ledger, so you can always see how a number got to where it is. Each row has the date, the activity, who made it (a staff member, "Online Store", "POS" or "Import") and the quantities after the change: unavailable, committed, available and on hand, with the change in brackets, like `(+2) 2`.

| Activity | Committed | Available | On hand |
| --- | --- | --- | --- |
| Order created | +n | -n | |
| Order fulfilled (order completed) | -n | | -n |
| Order cancelled or refunded | -n | +n | |
| POS sale | | -n | -n |
| Manual restock or correction | | +n or -n | +n or -n |
| CSV import | | to the file's quantity | same |

Orders, POS sales, completing, cancelling and imports write to the ledger by themselves. The product's stock and the ledger cannot disagree, because stock only moves through one service, `Leaf\Shop\Services\Inventory`. Use it in your own code too:

```php
use Leaf\Shop\Services\Inventory;

Inventory::record($product, 'manual_restock', ['available' => 10], ['note' => 'Supplier delivery']);
```

On a product page, **Adjust** takes a change (use a minus to remove stock) and a reason, and needs `inventory.adjust`. The product's own history sits underneath. **Settings > Inventory adjustments** shows every adjustment with filters for product, type, person and date.

- `GET /shop/api/inventory` with `product_id`, `activity`, `user`, `from`, `to` and `page`
- `GET /shop/api/products/{id}/inventory`
- `POST /shop/api/products/{id}/inventory` with `quantity` and `reason`

Each adjustment fires `inventory.adjusted` with the adjustment and the product, so webhooks (`inventory.*`) carry it. Run `php leaf shop:migrate` after updating: it adds the ledger table and a `committed` column on products. Existing stock counts as available, with no history before the update. Stock held by orders that are still open is counted as committed the first time you migrate.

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

Events: `product.created`, `product.updated`, `order.created`, `order.paid`, `order.shipped`, `order.completed`, `order.cancelled`, `order.failed`, `inventory.adjusted`.

## Sending webhooks

Every event above can also be posted to another system. List your endpoints in `config/shop.php`:

```php
'webhooks' => [
    [
        'url' => 'https://example.com/hooks/shoply',
        'secret' => _env('SHOPLY_WEBHOOK_SECRET'),
        'events' => ['order.*', 'product.created'], // omit for every event
    ],
],
```

Each delivery is a JSON `POST`:

```json
{
  "id": "6c1f0f0e-...",
  "event": "order.paid",
  "created_at": "2026-12-10T09:00:00+00:00",
  "data": { "order": { "id": 12, "total": 49.5, "status": "paid", "items": [] } }
}
```

`order.shipped` also carries `data.shipping_update`. Your endpoint should answer with a `2xx` within 5 seconds. The headers are:

- `X-Shoply-Event`: the event name.
- `X-Shoply-Delivery`: a unique id, the same across retries, so you can ignore repeats.
- `X-Shoply-Signature`: `t=<unix time>,v1=<signature>`, where the signature is the hex HMAC-SHA256 of `<t>.<raw body>` with your secret.

To check a request on the receiving end:

```php
$valid = \Leaf\Shop\Webhooks::verify(
    file_get_contents('php://input'),
    $_SERVER['HTTP_X_SHOPLY_SIGNATURE'] ?? '',
    $secret
);
```

Requests older than five minutes are rejected, so a captured request can't be replayed.

Deliveries are logged in `shop_webhook_deliveries` (run `php leaf shop:migrate` after updating). A failed delivery is retried by `php leaf shop:webhooks:retry`, up to 5 attempts in total, so run it from your scheduler. A broken endpoint never blocks the order or product action that triggered it.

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
