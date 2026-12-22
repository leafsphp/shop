<?php

namespace Leaf\Shop\Controllers;

/**
 * Shared by the small hosted pages (receipt, tracking, labels): escaping,
 * money and one plain page frame that prints cleanly.
 */
trait PublicPage
{
    protected function money($amount, ?string $currency): string
    {
        return $this->e(trim(($currency ?: '') . ' ' . number_format((float) $amount, 2)));
    }

    protected function e($value): string
    {
        return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
    }

    protected function wrap(string $title, string $body, string $css = ''): string
    {
        $title = $this->e($title);

        return <<<HTML
            <!doctype html>
            <html lang="en">
            <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="robots" content="noindex">
                <title>$title</title>
                <style>
                    * { box-sizing: border-box; }
                    body { margin: 0; padding: 1.5rem; font: 15px/1.5 system-ui, sans-serif; background: #f6f6f4; color: #1c1c1a; }
                    main { max-width: 34rem; margin: 0 auto; background: #fff; border-radius: 1rem; padding: 2rem; box-shadow: 0 1px 3px rgb(0 0 0 / .08); }
                    h1 { font-size: 1.375rem; margin: 0 0 .25rem; text-wrap: balance; }
                    .muted { color: #6b6b66; }
                    table { width: 100%; border-collapse: collapse; }
                    td { padding: .375rem 0; vertical-align: top; }
                    .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
                    .actions { margin-top: 1.5rem; }
                    button, .button { display: inline-block; padding: .625rem 1rem; border: 0; border-radius: .75rem; background: #1c1c1a; color: #fff; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
                    @media print { body { background: #fff; padding: 0; } main { box-shadow: none; border-radius: 0; } .noprint { display: none !important; } }
                    $css
                </style>
            </head>
            <body><main>$body</main></body>
            </html>
            HTML;
    }
}
