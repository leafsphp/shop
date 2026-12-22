<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Auth;
use Leaf\Shop\Core;

/**
 * Sign-in, sign-out and first-run setup for standalone mode. These routes
 * only exist when `standalone` is on in config/shop.php.
 */
class AuthController
{
    public function page()
    {
        if (Auth::check()) {
            return response()->redirect($this->home());
        }

        if (!Auth::hasAccounts()) {
            return $this->debug()
                ? response()->redirect(Core::mount() . '/setup')
                : response()->markup($this->frame('No owner yet', $this->noOwner()), 403);
        }

        return response()->markup($this->frame('Sign in', $this->form('login', 'Sign in', [
            ['email', 'Email', 'email', 'username'],
            ['password', 'Password', 'password', 'current-password'],
        ])));
    }

    public function login()
    {
        if (!Auth::verify(request()->get('_token', false))) {
            return response()->json(['error' => 'This page is out of date. Reload it and try again'], 419);
        }

        $error = Auth::attempt((string) request()->get('email', false), (string) request()->get('password', false));

        if ($error) {
            return response()->json(['error' => $error], 422);
        }

        return response()->json(['to' => $this->home()]);
    }

    public function logout()
    {
        if (!Auth::verify(request()->get('_token', false))) {
            return response()->json(['error' => 'This page is out of date. Reload it and try again'], 419);
        }

        Auth::logout();

        return response()->json(['to' => Core::mount() . '/login']);
    }

    /**
     * Make the first owner in the browser. Only while the store has no
     * account at all, and only in debug mode: on a live server the owner is
     * made with `php leaf shop:owner`, so a stranger cannot claim the store.
     */
    public function setup()
    {
        if (Auth::hasAccounts()) {
            return response()->redirect(Core::mount() . '/login');
        }

        if (!$this->debug()) {
            return response()->markup($this->frame('No owner yet', $this->noOwner()), 403);
        }

        return response()->markup($this->frame('Set up your store', $this->form('setup', 'Create owner account', [
            ['name', 'Your name', 'text', 'name'],
            ['email', 'Email', 'email', 'username'],
            ['password', 'Password', 'password', 'new-password'],
        ], 'You will be the owner of ' . htmlspecialchars((string) Core::config('name'), ENT_QUOTES, 'UTF-8') . '. Add the rest of your team in Settings afterwards.')));
    }

    public function create()
    {
        if (Auth::hasAccounts()) {
            return response()->json(['error' => 'This store already has an owner'], 403);
        }

        if (!$this->debug()) {
            return response()->json(['error' => 'Create the owner from the server with: php leaf shop:owner you@example.com'], 403);
        }

        if (!Auth::verify(request()->get('_token', false))) {
            return response()->json(['error' => 'This page is out of date. Reload it and try again'], 419);
        }

        $name = trim((string) request()->get('name', false));
        $email = (string) request()->get('email', false);
        $password = (string) request()->get('password', false);

        $errors = Auth::problems($email, $password);

        if ($name === '') {
            $errors['name'] = 'Enter your name';
        }

        if ($errors) {
            return response()->json(['error' => reset($errors), 'errors' => $errors], 422);
        }

        Auth::login(Auth::createOwner($name, $email, $password));

        return response()->json(['to' => $this->home()], 201);
    }

    protected function home(): string
    {
        return Core::mount() ?: '/';
    }

    protected function debug(): bool
    {
        return filter_var(_env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);
    }

    protected function noOwner(): string
    {
        return <<<'HTML'
            <p>This store has no owner account yet, so nobody can sign in.</p>
            <p>If this is your store, create the owner from the server:</p>
            <pre>php leaf shop:owner you@example.com</pre>
            HTML;
    }

    /**
     * A small form that posts as JSON, so it works with or without the
     * host's own CSRF protection
     */
    protected function form(string $action, string $button, array $fields, string $note = ''): string
    {
        $inputs = '';

        foreach ($fields as [$name, $label, $type, $autocomplete]) {
            $inputs .= "<label>$label<input name=\"$name\" type=\"$type\" autocomplete=\"$autocomplete\" required></label>";
        }

        $note = $note ? "<p class=\"note\">$note</p>" : '';
        $url = htmlspecialchars(Core::mount() . '/' . $action, ENT_QUOTES, 'UTF-8');
        $token = htmlspecialchars(Auth::token(), ENT_QUOTES, 'UTF-8');
        $csrf = class_exists('\Leaf\Anchor\CSRF') ? htmlspecialchars((string) \Leaf\Anchor\CSRF::token(), ENT_QUOTES, 'UTF-8') : '';

        return <<<HTML
            $note
            <form data-url="$url" data-token="$token" data-csrf="$csrf">
                $inputs
                <p class="error" role="alert" hidden></p>
                <button type="submit">$button</button>
            </form>
            <script>
                const form = document.querySelector('form');
                const error = form.querySelector('.error');

                form.addEventListener('submit', async (event) => {
                    event.preventDefault();

                    const body = Object.fromEntries(new FormData(form));
                    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };

                    body._token = form.dataset.token;

                    if (form.dataset.csrf) {
                        headers['X-CSRF-TOKEN'] = form.dataset.csrf;
                    }

                    form.querySelector('button').disabled = true;
                    error.hidden = true;

                    try {
                        const response = await fetch(form.dataset.url, { method: 'POST', headers, credentials: 'same-origin', body: JSON.stringify(body) });
                        const result = await response.json();

                        if (response.ok) {
                            window.location.assign(result.to);

                            return;
                        }

                        error.textContent = result.error || 'Something went wrong';
                    } catch (problem) {
                        error.textContent = 'Could not reach the server. Try again';
                    }

                    error.hidden = false;
                    form.querySelector('button').disabled = false;
                });
            </script>
            HTML;
    }

    protected function frame(string $title, string $body): string
    {
        $store = htmlspecialchars((string) Core::config('name'), ENT_QUOTES, 'UTF-8');

        return <<<HTML
            <!doctype html>
            <html lang="en">
            <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="robots" content="noindex">
                <title>$title · $store</title>
                <style>
                    * { box-sizing: border-box; }
                    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0b0b0b; color: #1f1f1f; font: 15px/1.5 Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
                    main { width: 100%; max-width: 400px; padding: 36px 32px; border-radius: 24px; background: #fff; }
                    .store { margin: 0 0 4px; color: #6b6b6b; font-size: 14px; }
                    h1 { margin: 0 0 20px; font-size: 26px; font-weight: 600; letter-spacing: -0.02em; }
                    p { margin: 0 0 14px; }
                    .note { color: #6b6b6b; }
                    label { display: block; margin-bottom: 14px; font-weight: 500; }
                    input { display: block; width: 100%; height: 42px; margin-top: 6px; padding: 0 12px; border: 1px solid #d0d0d0; border-radius: 12px; font: inherit; }
                    input:focus { outline: 2px solid #1f1f1f; outline-offset: -1px; }
                    button { width: 100%; height: 44px; margin-top: 6px; border: 0; border-radius: 999px; background: #1a1a1a; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
                    button:disabled { opacity: .6; cursor: default; }
                    .error { padding: 10px 12px; border-radius: 12px; background: #fdecea; color: #8e1f0b; }
                    pre { margin: 0 0 14px; padding: 14px 16px; overflow-x: auto; border-radius: 12px; background: #f4f4f4; font: 13px/1.6 ui-monospace, "SF Mono", Menlo, monospace; }
                </style>
            </head>
            <body>
                <main>
                    <p class="store">$store</p>
                    <h1>$title</h1>
                    $body
                </main>
            </body>
            </html>
            HTML;
    }
}
