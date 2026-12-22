<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\Role;
use Leaf\Shop\Models\Staff;

/**
 * Sign-in for standalone mode, where Shoply is the whole app and there is
 * no host sign-in to lean on. Staff sign in with an email and a password,
 * kept in `shop_staff`.
 */
class Auth
{
    protected const KEY = 'shoply_staff';
    protected const TOKEN = 'shoply_token';

    /** failed tries before an account is locked, and for how long */
    public const MAX_TRIES = 5;
    public const LOCK_MINUTES = 15;
    public const MIN_PASSWORD = 8;

    /** a real hash to check against when no account matches, so both cases take the same time */
    protected const DUMMY = '$2y$12$eK0Xd8Mxn5zFQ2yM5CTnfeaxXOmEM27Co10jvgfts4iguiGyQM.bC';

    protected static $staff = false;

    protected static function session(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE || headers_sent()) {
            return;
        }

        $secure = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';

        session_set_cookie_params([
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
            'secure' => $secure,
        ]);

        session_start();
    }

    /**
     * The staff member who is signed in, if any
     */
    public static function staff(): ?Staff
    {
        if (static::$staff !== false) {
            return static::$staff;
        }

        static::session();

        $held = $_SESSION[static::KEY] ?? null;
        $staff = null;

        if (is_array($held) && isset($held['id'], $held['mark'])) {
            try {
                $staff = Staff::whereNotNull('password')->find($held['id']);
            } catch (\Throwable $error) {
                $staff = null;
            }

            // a changed password signs every other session out
            if ($staff && !hash_equals(static::mark($staff), (string) $held['mark'])) {
                $staff = null;
            }
        }

        return static::$staff = $staff;
    }

    public static function check(): bool
    {
        return static::staff() !== null;
    }

    public static function user(): ?array
    {
        $staff = static::staff();

        return $staff ? ['id' => $staff->user_id, 'name' => $staff->name, 'email' => $staff->email] : null;
    }

    /**
     * Try an email and password. Returns null when the person is now signed
     * in, or the message to show them.
     */
    public static function attempt(string $email, string $password): ?string
    {
        $wrong = 'That email and password do not match';
        $email = strtolower(trim($email));

        $staff = $email === '' ? null : Staff::whereNotNull('password')->where('user_id', $email)->first();

        if (!$staff) {
            password_verify($password, static::DUMMY);

            return $wrong;
        }

        if ($staff->locked_until && strtotime((string) $staff->locked_until) > time()) {
            return 'Too many tries. Wait ' . static::LOCK_MINUTES . ' minutes and try again';
        }

        if (!password_verify($password, (string) $staff->password)) {
            $tries = (int) $staff->failed_logins + 1;
            $locked = $tries >= static::MAX_TRIES;

            $staff->update([
                'failed_logins' => $locked ? 0 : $tries,
                'locked_until' => $locked ? date('Y-m-d H:i:s', time() + static::LOCK_MINUTES * 60) : null,
            ]);

            return $locked ? 'Too many tries. Wait ' . static::LOCK_MINUTES . ' minutes and try again' : $wrong;
        }

        $staff->update(['failed_logins' => 0, 'locked_until' => null]);

        static::login($staff);

        return null;
    }

    public static function login(Staff $staff): void
    {
        static::session();

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }

        $_SESSION[static::KEY] = ['id' => $staff->id, 'mark' => static::mark($staff)];
        static::$staff = $staff;

        Permissions::reset();
    }

    public static function logout(): void
    {
        static::session();

        unset($_SESSION[static::KEY], $_SESSION[static::TOKEN]);

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }

        static::$staff = null;

        Permissions::reset();
    }

    /**
     * A token the sign-in, sign-out and setup forms must send back, so
     * another site cannot post them for a visitor
     */
    public static function token(): string
    {
        static::session();

        if (empty($_SESSION[static::TOKEN])) {
            $_SESSION[static::TOKEN] = bin2hex(random_bytes(24));
        }

        return $_SESSION[static::TOKEN];
    }

    public static function verify($token): bool
    {
        static::session();

        $held = $_SESSION[static::TOKEN] ?? '';

        return is_string($token) && $held !== '' && hash_equals($held, $token);
    }

    /**
     * Does anyone have a password yet? Until then the store has no owner
     * who can sign in.
     */
    public static function hasAccounts(): bool
    {
        try {
            return Staff::whereNotNull('password')->exists();
        } catch (\Throwable $error) {
            return false;
        }
    }

    /**
     * What is wrong with these account details, by field
     */
    public static function problems(string $email, ?string $password, ?int $ignore = null, bool $needsPassword = true): array
    {
        $errors = [];
        $email = strtolower(trim($email));

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'Enter an email address';
        } else {
            $taken = Staff::where('user_id', $email);

            if ($ignore) {
                $taken->where('id', '!=', $ignore);
            }

            if ($taken->exists()) {
                $errors['email'] = 'This person is already on the team';
            }
        }

        if (($needsPassword || ($password !== null && $password !== '')) && strlen((string) $password) < static::MIN_PASSWORD) {
            $errors['password'] = 'Use at least ' . static::MIN_PASSWORD . ' characters';
        }

        return $errors;
    }

    /**
     * Add the first owner of a standalone store
     */
    public static function createOwner(string $name, string $email, string $password): Staff
    {
        Permissions::seed();

        $email = strtolower(trim($email));

        return Staff::create([
            'user_id' => $email,
            'name' => trim($name) ?: null,
            'email' => $email,
            'role_id' => Role::where('slug', 'owner')->first()->id,
            'password' => static::hash($password),
        ]);
    }

    public static function hash(string $password): string
    {
        return password_hash($password, PASSWORD_DEFAULT);
    }

    protected static function mark(Staff $staff): string
    {
        return substr(hash('sha256', (string) $staff->password), 0, 24);
    }
}
