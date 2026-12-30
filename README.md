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

The admin follows the layout and wording of Shopify's admin (Orders with payment and fulfillment status, Products, Customers, Settings), so someone who has run a Shopify store already knows where things are. The colours and type are Shoply's own.

- **Admin** at `/shop`: products, orders, customers. It ships pre-built in `dist/`, so the host app needs no Node tooling.
- **Admin API** at `/shop/api`: everything the admin does goes through it.
- **Storefront API** at `/shop/storefront`: public endpoints for listing products and placing an order from your own pages.
- **Tables** prefixed with `shop_`, so they never collide with tables your app already has.

## Based on Selll

Shoply is based on [Selll](https://github.com/selllhq/selll), an online store platform built on Leaf and in development since 2025. Selll's product, order, customer and checkout code was carried over and repackaged here, so any Leaf MVC app can install it as a package.

## Standalone mode

Shoply can be the whole app. Use this when your storefront is a separate site, such as a React app on its own domain, or when you only sell in person and need nothing but the admin and the till.

```php
// config/shop.php
return [
    'standalone' => true,
    'cors' => ['https://mystore.com'],      // sites that may call the storefront API
    'store_url' => 'https://mystore.com',   // where "View store" in the admin goes
];
```

Standalone changes three things:

- **Shoply takes the root.** The admin is at `/`, its API at `/api` and the storefront API at `/storefront`. The Leaf welcome page no longer shows. Set `path` to mount it somewhere else.
- **Shoply signs your staff in.** There is no host sign-in to lean on, so staff sign in at `/login` with an email and a password, and `guard` and `user` are not needed. Add people under Settings, Users and permissions, each with a role and a password.
- **Another site can call the storefront API.** List its origin under `cors`, or use `'*'` for any. Only `/storefront` is opened. The admin API never is.

Create the first owner from the server:

```bash
php leaf shop:owner you@example.com
```

It asks for a password. Run it again for the same email to reset a forgotten one. In debug mode, opening the store for the first time offers a setup page that does the same thing in the browser. That page is off on a live server, so a stranger cannot claim a store that has no owner yet.

- Passwords are hashed and never returned by the API.
- Five wrong passwords lock an account for 15 minutes.
- Changing someone's password signs them out everywhere.

From a storefront on another origin:

```js
const response = await fetch('https://shop.mystore.com/storefront/products');
const products = await response.json();
```

## Staff and roles

The `guard` decides who gets into the admin. Roles decide what they can do once they are in. Open Settings, then Users and permissions, to add staff and edit roles.

A role is a set of permissions:

| Permission | Lets them |
| --- | --- |
| `products.read` | see products and categories |
| `products.write` | create, edit, archive and import products |
| `inventory.adjust` | change stock levels |
| `inventory.history` | see the stock history: every change to stock, with who made it and why |
| `orders.read` | see orders, customers and payment links |
| `orders.write` | create orders, take payment, ship and complete them |
| `pos.sell` | use the point of sale |
| `refunds` | cancel an order that was already paid. Shoply restocks it and tells the customer; the money is refunded by hand, from your payment provider |
| `finance.read` | see invoices and revenue |
| `settings` | change store settings |
| `staff.manage` | manage staff and roles |
| `webhooks` | manage outgoing webhooks |

Shoply creates five roles for you: owner (everything, cannot be edited), manager, cashier, inventory and finance. Change them, or make your own.

- Each person on the team has the `user_id` your app's sign-in gives them. Shoply asks Leaf Auth (`auth()->id()`), or the `user` callable in `config/shop.php` if you set one.
- A store with no staff yet treats everyone the guard lets in as an owner, so nothing breaks when you upgrade. Add yourself as an owner first, then the rest of your team. After that, a signed-in person who is not on the team is refused.
- Routes check permissions on the server and answer 403 when the role does not allow the request. The admin also hides buttons and pages the role cannot use.
- Someone with `inventory.adjust` but not `products.write` can change a product's stock and nothing else.
- Only the owner has `inventory.history` to begin with, so an owner can check what staff did to the stock without staff reading the same record. Tick it on any role that should see it too.
- The store always keeps at least one owner. A role that still has people on it cannot be deleted.
- `settings` covers delivery areas. `webhooks` is reserved for a webhook screen, which does not exist in the admin yet.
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

- A link can be paused and reopened. A single-use link closes itself when its first payment lands. Two people who open it before either has paid can both pay.
- A product link follows the product's current price. A link for an amount keeps that amount.
- Links need `leafs/billing` and a provider, the same as checkout. Without them the page says online payment is not set up.
- `POST /shop/storefront/links/pay` is the public call behind the page and is exempt from CSRF checks, like the payment webhook.
- Creating a link fires `payment_link.created` for listeners and outgoing webhooks.
- Run `php leaf shop:migrate` after updating. It adds the SKU and barcode columns and the payment links table.

## Point of sale

Open Point of sale in the admin to sell at the counter. Click the scan box and scan a barcode with any USB or Bluetooth scanner (they type the code and press Enter), or type a SKU. Each scan adds one to the cart, and the same code again adds another. For goods with no code on them, type part of the name and pick the product from the list. Scan with camera uses the camera on a phone, tablet or laptop, in any browser that can open one, Safari on an iPhone included. The page has to be served over https, or from localhost, for the browser to allow the camera.

When the cart is right, choose how the customer paid: cash, card terminal or transfer. Shoply never marks a counter sale as paid on its own, because it cannot see your till or terminal. Picking the method is what records the payment and fires `order.paid`.

- Sales do not need a customer. They are filed under a single Walk-in customer, and `source` is `pos`.
- Stock is checked the same way as online checkout, so you cannot sell more than you have.
- The method is saved on the order (`payment_provider` is `cash`, `terminal` or `transfer`).
- Type what the customer handed over under Cash given and the till shows the change. It is saved on the order and printed on the receipt.
- Add a customer to a sale with a name and a phone number or email. The sale goes on their record and they get the same messages as an online buyer.
- After a sale, Print receipt opens a receipt sized for an 80mm receipt printer. It also prints on plain paper. Every order has one at `/shop/receipt/{token}`, and the Receipt button on an order opens it.
- From your own code: `GET /shop/api/pos/lookup?code=`, `GET /shop/api/pos/search?q=`, `POST /shop/api/pos/sale` with `items` (and an optional `customer`), then `POST /shop/api/orders/{id}/paid` with `method` and an optional `tendered`.

### Barcode labels

A product with no barcode of its own can still be scanned. Give it a SKU (the product form can generate one), then press Print label. Shoply draws a Code 128 barcode of the product's barcode, or of its SKU when it has none, which are the same two codes the till looks up. Print labels on the Products screen prints one for every product in the list.

- Labels are 50 by 30 mm with the name, the code and the price. Print at 100% scale.
- `/shop/labels?ids=1,2,3&copies=2` from your own code. It needs the `products.read` permission.

## Quantity prices

For wholesale. On a product, under Pricing, add a quantity and a lower price: someone who buys that many or more pays the lower price for each one. A product can have several steps.

| Buys | Pays each |
| --- | --- |
| 1 to 5 | 45.00 |
| 6 to 11 | 42.00 |
| 12 or more | 40.00 |

- The price is worked out on the server for every kind of order: the storefront, the till, orders made by hand and product payment links.
- The same product on two lines of an order counts as one quantity.
- The storefront API returns `price_tiers` on each product (`[{ "min": 6, "price": 42 }]`), so your product page can show them.
- A quantity price has to start at 2 or more and be lower than the regular price.
- From your own code: `$product->priceFor(12)`.

## Delivery

An order can be picked up or delivered. Under Settings, Shipping and delivery, list the zones you deliver to and what each costs. The rate is added to the order total and always comes from the zone, never from the request.

```js
// your checkout page
const { zones } = await fetch('/shop/storefront/delivery').then((response) => response.json());

await fetch('/shop/storefront/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        customer,
        items,
        delivery: { method: 'delivery', zone_id: zones[0].id, address: '12 Ring Rd, Osu' },
    }),
});
```

- `method` is `delivery` or `pickup`. Leave `delivery` out and the order works as it always has.
- With no delivery zones set up, delivery is free and needs only an address. Once there are zones, a delivery has to name one.
- A paid order closes itself when its delivery is marked delivered. Counter sales close as soon as they are paid, since the customer already has the goods.
- On an order, Add delivery update records where it is: preparing, ready for pickup, out for delivery, delivered or failed. Add the rider's name and phone and the customer sees them.
- Every update is emailed and texted to the customer (see below), and shown on a page they can follow at `/shop/track/{token}`. Copy tracking link on the order gives you the link.
- Updates fire `order.shipped`, and `order.delivered` when the status is delivered. Both carry the order and the update.
- From your own code: `POST /shop/api/orders/{id}/shipping` with `status`, `message`, `courier_name`, `courier_phone`, `carrier`, `tracking_id` and `estimated_delivery_date`.

## Email notifications

Install `leafs/mail` (`composer require leafs/mail`) and configure it as you would for any Leaf app. Shoply then emails the customer when an order is paid, on every delivery update and when it is cancelled, with the items and total in each. Walk-in counter sales have no email address, so nothing is sent for them.

```php
// config/shop.php
return [
    'notifications' => [
        'admin' => 'orders@yourstore.com', // also email the owner when an order is paid
        'events' => ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'],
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

## SMS

Shoply texts the customer when an order is paid, on every delivery update and when an order is cancelled. It does not talk to an SMS company itself. You give it a `driver`, a function that sends one text with the provider you use, and you can swap providers by changing only that function:

```php
// config/shop.php
return [
    'sms' => [
        'driver' => function (array $sms) {
            // $sms has: to, message, from, event, order
            $payload = [
                'to' => $sms['to'],
                'from' => $sms['from'],
                'text' => $sms['message'],
            ];

            $response = fetch()->post('https://api.your-sms-provider.com/send', $payload);

            return $response->status === 200;
        },
        'from' => 'MyStore',                // the sender name handed to the driver
        'admin' => '+233200000000',         // also text the owner when an order is paid
        'events' => ['order.paid', 'order.shipped', 'order.delivered', 'order.cancelled'],
        'templates' => [
            'order.paid' => fn ($order) => "Thanks! Order #{$order->id} is paid.",
        ],
    ],
];
```

- No driver, no texts. Nothing else in the store depends on it.
- A driver that returns `false` or throws marks the text as failed. It never fails the order.
- Customers need a phone number on their record. Numbers are passed to the driver as typed.
- From your own code: `Leaf\Shop\Sms::send('+233200000000', 'Your order is ready')`.

### Writing to a customer

Open a customer and press Send message to email or text them by hand. The customer page and each order list every message the store sent, with the ones that failed and why. They are kept in `shop_messages`.

- `POST /shop/api/customers/{id}/message` with `channel` (`email` or `sms`), `body`, and a `subject` for email. It needs `orders.write`.
- `GET /shop/api/messages` with `customer_id` or `order_id`.

## Order timeline

Every order keeps a history: when it was placed and where, payments, delivery updates, fulfillment, cancellation, and each email and text the store sent about it. Changes made in the admin or at the till carry the name of the staff member who made them. The name comes from the person's staff record, or from the `name` your `user` callable returns in `config/shop.php`.

Staff can also leave comments on an order for each other. Customers never see them.

- In the admin: open an order and scroll to Timeline.
- From your own code: `GET /shop/api/orders/{id}` returns the history as `timeline`, newest first, and `POST /shop/api/orders/{id}/comments` with a `body` adds a comment.

The history is kept in `shop_order_events`, which `php leaf shop:migrate` adds. Orders placed before that still show their main moments.

## Printing orders

An order can go on paper three ways, all from the buttons at the top of the order:

- **Print order** is the sheet for the team that packs it: every item with a tick box, the quantity, SKU and barcode, the customer and their phone, where it is going, the customer's note and any staff comments. A box at the top says PAID, or NOT PAID with the amount to collect. It has no prices per line, and lines for "Packed by" and "Checked by".
- **Print invoice** and **Print receipt** are for the customer and show once the order is paid. The invoice is stamped Paid, and printing it again gives the same invoice number. The receipt fits an 80mm receipt printer.

On the Orders list, "Print to fulfill" prints a sheet for every unfulfilled order on screen, one order to a page, so a morning's orders can be handed to the team in one go.

- From your own code: `/shop/orders/print?ids=4,7` prints those orders, and with no `ids` it prints every open order. Add `&print=1` to open the print dialog straight away. It is for staff who can see orders or use the till.

## Invoices

Open an order and press Invoice to issue one, or use Invoices in the admin to write one for a job that has no order. Each invoice gets a number (`INV-0001`, set the prefix with `invoice_prefix` in `config/shop.php`) and a hosted page at `/shop/invoice/{token}`. The link is unguessable, so you can send it to the customer. The page prints cleanly: Print or save as PDF in the browser gives a PDF copy.

An invoice is a snapshot. The lines and total are copied when it is issued, so changing a product price later never rewrites an invoice the customer already has. Asking for the invoice of the same order again returns the one that exists.

- When an order is paid, its invoice flips to paid. Invoices without an order are marked paid by hand.
- If the invoice belongs to an unpaid order and online payments are set up, the page shows a Pay online button.
- Events `invoice.created` and `invoice.paid` reach listeners and outgoing webhooks.
- From your own code: `POST /shop/api/invoices` with `order_id`, or with `customer_name` and `items` (`name`, `quantity`, `amount`) for an ad hoc one; `POST /shop/api/invoices/{id}/paid`.

## Importing from Shopify

Products and customers both come across from the CSV files Shopify exports. Each import has a Preview that shows what will happen before anything is saved.

### Products

In Shopify, open Products, choose Export, and download the products CSV. In the Shoply admin, open Products, press Import, choose the file and press Preview, then Import.

Shoply reads title, description (HTML turned into text), type as category, SKU, barcode, price, inventory quantity (when Shopify tracked it), shipping flag, images (by URL) and status. Draft and archived products come in archived.

- Shopify renamed the columns in this file: "Handle" is now "URL handle", "Variant Price" is "Price", "Variant SKU" is "SKU" and so on. Shoply reads both the new names and the old ones.
- Shoply has no product variants yet. Shopify writes one row per variant, so only the first variant of each product is imported, and the report says how many extra variants were skipped.
- When Shopify lists several barcodes for a product, the first one is kept.
- Images are kept as the URLs Shopify gave, they are not downloaded. Keep the Shopify files available until you re-upload them.
- Running the same file again makes no copies. A row updates the product with the same SKU, or the same name when it has no SKU. That update overwrites the name, price, status and stock you have in Shoply with what the file says.
- If a SKU or barcode already belongs to a different product, the product is imported with that field left empty and the report says so.
- From your own code: `POST /shop/api/import/shopify` with a `file` upload, and `dry_run=1` to preview.

### Customers

In Shopify, open Customers, choose Export, and download the customers CSV. In the Shoply admin, open Customers and press Import. It needs `orders.write`.

Shoply reads first and last name, email, phone, the default address, city, country code and note.

- A row needs an email or a phone number, because that is how a customer is recognised. Rows with neither are skipped and listed in the report.
- Running the same file again makes no copies. A row updates the customer with the same email, or the same phone number when it has no email.
- A value in the file replaces the one in Shoply. An empty cell leaves what Shoply has alone.
- Marketing consent, tags, total spent and total orders are not imported. Past orders stay in Shopify.
- From your own code: `POST /shop/api/import/shopify/customers` with a `file` upload, and `dry_run=1` to preview.

## Exporting products

On the Products page, Export downloads every product as a CSV in Shopify's product format. Tick some products first and the Export in the bar above the list downloads only those. The file opens in a spreadsheet, imports into Shopify, and imports back into Shoply or another Shoply store.

- Each product is written as a single variant, with its name, description, categories (as Type), status, SKU, barcode, price, stock and pictures.
- Pictures are written as full URLs, so the store has to be reachable from the internet for another system to fetch them.
- Quantity prices and stock history are not in the file.
- From your own code: `GET /shop/api/export/shopify`, with `ids=1,2,3` for only those products. It needs `products.read`.

## Selecting several products

Tick the box beside products on the Products page to act on them together: print their labels, export them, archive them or set them as active. The box in the header ticks everything in the current view.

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

On a product page, **Adjust** takes a change (use a minus to remove stock) and a reason, and needs `inventory.adjust`. The product's own history sits underneath. **Products > Inventory** shows every adjustment with filters for product, type, person and date. Both need `inventory.history`, which only the owner has until you give it to a role. Someone without it can still adjust stock, and their change is still recorded.

- `GET /shop/api/inventory` with `product_id`, `activity`, `user`, `from`, `to` and `page`
- `GET /shop/api/products/{id}/inventory`
- `POST /shop/api/products/{id}/inventory` with `quantity` and `reason`

Each adjustment fires `inventory.adjusted` with the adjustment and the product, so webhooks (`inventory.*`) carry it. Run `php leaf shop:migrate` after updating: it adds the ledger table and a `committed` column on products. Existing stock counts as available, with no history before the update. Stock held by orders that are still open is counted as committed the first time you migrate.

## Reacting to orders

Shoply sends its own emails and texts (see Email notifications and SMS). For anything else, it fires events and your app decides what to do:

```php
\Leaf\Shop\Events::on('order.created', function ($order) {
    // notify the store owner
});

\Leaf\Shop\Events::on('order.shipped', function ($order, $update) {
    // tell the customer
});
```

Events: `product.created`, `product.updated`, `order.created`, `order.paid`, `order.shipped`, `order.delivered`, `order.completed`, `order.cancelled`, `order.failed`, `inventory.adjusted`.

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
