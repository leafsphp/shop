<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\WebhookDelivery;

/**
 * Outgoing signed webhooks. Every event fired through Leaf\Shop\Events is
 * posted as JSON to the endpoints listed under `webhooks` in config/shop.php:
 *
 *   'webhooks' => [
 *       ['url' => 'https://example.com/hook', 'secret' => 'whsec_...', 'events' => ['order.*']],
 *   ],
 *
 * Each request carries:
 *   X-Shoply-Event      the event name
 *   X-Shoply-Delivery   a unique id, the same across retries
 *   X-Shoply-Signature  t=<unix time>,v1=<hex hmac sha256 of "<t>.<body>" using the secret>
 */
class Webhooks
{
    public const MAX_ATTEMPTS = 5;

    public static function endpoints(): array
    {
        return array_values(array_filter(
            (array) Core::config('webhooks'),
            fn ($endpoint) => is_array($endpoint) && !empty($endpoint['url']) && !empty($endpoint['secret'])
        ));
    }

    /**
     * Does an endpoint's `events` filter match this event? Empty means all,
     * and `order.*` matches every order event.
     */
    public static function matches(array $endpoint, string $event): bool
    {
        $filters = (array) ($endpoint['events'] ?? ['*']);

        if (!$filters) {
            return true;
        }

        foreach ($filters as $filter) {
            if ($filter === '*' || $filter === $event) {
                return true;
            }

            if (substr($filter, -2) === '.*' && strpos($event, substr($filter, 0, -1)) === 0) {
                return true;
            }
        }

        return false;
    }

    public static function sign(string $body, string $secret, ?int $timestamp = null): string
    {
        $timestamp = $timestamp ?? time();

        return 't=' . $timestamp . ',v1=' . hash_hmac('sha256', $timestamp . '.' . $body, $secret);
    }

    /**
     * Check a signature header on the receiving side. Rejects requests older
     * than $tolerance seconds so a captured request can't be replayed.
     */
    public static function verify(string $body, string $header, string $secret, int $tolerance = 300): bool
    {
        $parts = [];

        foreach (explode(',', $header) as $pair) {
            [$key, $value] = array_pad(explode('=', $pair, 2), 2, '');
            $parts[trim($key)] = trim($value);
        }

        if (!isset($parts['t'], $parts['v1']) || !ctype_digit($parts['t'])) {
            return false;
        }

        if (abs(time() - (int) $parts['t']) > $tolerance) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $parts['t'] . '.' . $body, $secret), $parts['v1']);
    }

    /**
     * Called by Events::fire. Never throws: a broken endpoint must not break
     * the order or product action that triggered it.
     */
    public static function dispatch(string $event, array $payload): void
    {
        try {
            $endpoints = array_filter(static::endpoints(), fn ($e) => static::matches($e, $event));

            if (!$endpoints) {
                return;
            }

            $body = static::body($event, $payload);

            foreach ($endpoints as $endpoint) {
                $delivery = WebhookDelivery::create([
                    'uuid' => static::uuid(),
                    'endpoint' => $endpoint['url'],
                    'event' => $event,
                    'payload' => $body,
                    'status' => 'pending',
                    'attempts' => 0,
                ]);

                static::attempt($delivery, $endpoint['secret']);
            }
        } catch (\Throwable $e) {
            error_log('Shoply webhook dispatch failed: ' . $e->getMessage());
        }
    }

    /**
     * Retry deliveries that failed, up to MAX_ATTEMPTS. Returns how many were retried.
     */
    public static function retryFailed(): int
    {
        $secrets = [];

        foreach (static::endpoints() as $endpoint) {
            $secrets[$endpoint['url']] = $endpoint['secret'];
        }

        $count = 0;

        $failed = WebhookDelivery::where('status', 'failed')
            ->where('attempts', '<', static::MAX_ATTEMPTS)
            ->get();

        foreach ($failed as $delivery) {
            if (!isset($secrets[$delivery->endpoint])) {
                continue;
            }

            static::attempt($delivery, $secrets[$delivery->endpoint]);
            $count++;
        }

        return $count;
    }

    protected static function attempt(WebhookDelivery $delivery, string $secret): void
    {
        $body = $delivery->payload;

        $handle = curl_init($delivery->endpoint);
        curl_setopt_array($handle, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 5,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'User-Agent: Shoply-Webhooks/' . Core::VERSION,
                'X-Shoply-Event: ' . $delivery->event,
                'X-Shoply-Delivery: ' . $delivery->uuid,
                'X-Shoply-Signature: ' . static::sign($body, $secret),
            ],
        ]);

        $response = curl_exec($handle);
        $code = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        $error = curl_error($handle);

        $ok = $response !== false && $code >= 200 && $code < 300;

        $delivery->update([
            'status' => $ok ? 'delivered' : 'failed',
            'attempts' => $delivery->attempts + 1,
            'response_code' => $code ?: null,
            'response_body' => $response === false ? $error : substr((string) $response, 0, 1000),
            'last_attempt_at' => date('Y-m-d H:i:s'),
        ]);
    }

    /**
     * The JSON body. The payload is whatever the event passes to listeners:
     * the first argument is the product or order, the second (order.shipped) the shipping update.
     */
    protected static function body(string $event, array $payload): string
    {
        $subject = strtok($event, '.');
        $data = [];

        foreach ($payload as $index => $item) {
            $key = $index === 0 ? $subject : ($subject === 'order' ? 'shipping_update' : ($subject === 'inventory' ? 'product' : 'extra_' . $index));
            $data[$key] = is_object($item) && method_exists($item, 'toArray') ? $item->toArray() : $item;
        }

        // the admin hangs the order's timeline on it, staff comments included.
        // Those are for the team and never leave the store.
        if ($subject === 'order' && is_array($data['order'] ?? null)) {
            unset($data['order']['timeline']);
        }

        if (isset($payload[0]) && $subject === 'order' && is_object($payload[0]) && method_exists($payload[0], 'items')) {
            $data['order']['items'] = $payload[0]->items()->get()->toArray();
        }

        return json_encode([
            'id' => static::uuid(),
            'event' => $event,
            'created_at' => gmdate('c'),
            'data' => $data,
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    protected static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
