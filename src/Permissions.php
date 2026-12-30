<?php

namespace Leaf\Shop;

use Leaf\Shop\Models\Role;
use Leaf\Shop\Models\Staff;

/**
 * What a signed-in person may do in the admin.
 *
 * The guard in config/shop.php still decides who gets in at all. This sits
 * on top of it: once someone is through, their role decides what they can do.
 */
class Permissions
{
    /**
     * Every permission and what it allows
     */
    public const ALL = [
        'products.read' => 'See products and categories',
        'products.write' => 'Create, edit, archive and import products',
        'inventory.adjust' => 'Change stock levels',
        'inventory.history' => 'See the stock history: every change and who made it',
        'orders.read' => 'See orders, customers and payment links',
        'orders.write' => 'Create orders, take payment, ship and complete them',
        'pos.sell' => 'Use the point of sale',
        'refunds' => 'Cancel paid orders',
        'finance.read' => 'See invoices and revenue',
        'settings' => 'Change store settings',
        'staff.manage' => 'Manage staff and roles',
        'webhooks' => 'Manage outgoing webhooks',
    ];

    public const DEFAULT_ROLES = [
        'owner' => [
            'name' => 'Owner',
            'description' => 'Everything, always. Cannot be edited.',
            'permissions' => ['*'],
        ],
        'manager' => [
            'name' => 'Manager',
            'description' => 'Runs the store day to day.',
            'permissions' => [
                'products.read', 'products.write', 'inventory.adjust', 'orders.read', 'orders.write',
                'pos.sell', 'refunds', 'finance.read', 'settings', 'webhooks',
            ],
        ],
        'cashier' => [
            'name' => 'Cashier',
            'description' => 'Sells at the counter.',
            'permissions' => ['products.read', 'orders.read', 'pos.sell'],
        ],
        'inventory' => [
            'name' => 'Inventory',
            'description' => 'Restocks and keeps products accurate.',
            'permissions' => ['products.read', 'products.write', 'inventory.adjust'],
        ],
        'finance' => [
            'name' => 'Finance',
            'description' => 'Reads orders, invoices and revenue.',
            'permissions' => ['orders.read', 'finance.read'],
        ],
    ];

    protected static ?array $cache = null;

    /**
     * Who is signed in. The host can return an id, or an array with id, name and email,
     * from a `user` callable in config/shop.php. Without one we ask Leaf Auth.
     */
    public static function user(): ?array
    {
        if (Core::config('standalone')) {
            return Auth::user();
        }

        $user = null;

        if (is_callable(Core::config('user'))) {
            $user = Core::config('user')();
        } elseif (function_exists('auth')) {
            try {
                $id = auth()->id();
                $user = $id !== null ? ['id' => $id] : null;
            } catch (\Throwable $e) {
                $user = null;
            }
        }

        if ($user === null || $user === '' || $user === false) {
            return null;
        }

        if (!is_array($user)) {
            $user = ['id' => $user];
        }

        return isset($user['id']) && $user['id'] !== '' ? $user : null;
    }

    /**
     * A name for the signed-in person, for the record of who did what
     */
    public static function actor(): ?string
    {
        $user = static::user();

        if (!$user) {
            return null;
        }

        try {
            $staff = Staff::where('user_id', (string) $user['id'])->first();
        } catch (\Throwable $e) {
            $staff = null;
        }

        return ($staff->name ?? null) ?: ($user['name'] ?? null) ?: ($staff->email ?? null) ?: ($user['email'] ?? null) ?: null;
    }

    /**
     * The role the current person holds. Null means no access at all.
     *
     * A store with no staff yet is not locked out: whoever the guard lets in
     * is the owner until staff are added.
     */
    public static function role(): ?array
    {
        if (static::$cache === null) {
            static::$cache = static::resolve() ?? [];
        }

        return static::$cache ?: null;
    }

    public static function reset(): void
    {
        static::$cache = null;
    }

    protected static function resolve(): ?array
    {
        $owner = ['slug' => 'owner', 'name' => 'Owner', 'permissions' => ['*']];

        try {
            if (Staff::count() === 0) {
                return $owner;
            }

            $user = static::user();

            if (!$user) {
                return null;
            }

            $staff = Staff::where('user_id', (string) $user['id'])->first();
            $role = $staff ? Role::find($staff->role_id) : null;

            return $role ? [
                'slug' => $role->slug,
                'name' => $role->name,
                'permissions' => $role->slug === 'owner' ? ['*'] : (array) $role->permissions,
            ] : null;
        } catch (\Throwable $e) {
            // tables not migrated yet: behave as before roles existed.
            // Any other failure gives no access, never more of it.
            return static::migrated() ? null : $owner;
        }
    }

    /**
     * Has shop:migrate created the staff table?
     */
    protected static function migrated(): bool
    {
        try {
            return (new Staff())->getConnection()->getSchemaBuilder()->hasTable('shop_staff');
        } catch (\Throwable $e) {
            return true;
        }
    }

    public static function can(string ...$permissions): bool
    {
        $role = static::role();

        if (!$role) {
            return false;
        }

        if (in_array('*', $role['permissions'], true)) {
            return true;
        }

        foreach ($permissions as $permission) {
            if (in_array($permission, $role['permissions'], true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * The permissions of the current person, for the admin to hide what they cannot use
     */
    public static function granted(): array
    {
        $role = static::role();

        if (!$role) {
            return [];
        }

        return in_array('*', $role['permissions'], true) ? array_keys(static::ALL) : $role['permissions'];
    }

    /**
     * Keep only permissions that exist
     */
    public static function clean($permissions): array
    {
        $permissions = is_array($permissions) ? $permissions : [];

        return array_values(array_intersect(array_keys(static::ALL), array_map('strval', $permissions)));
    }

    /**
     * Create the default roles that are missing
     */
    public static function seed(): void
    {
        foreach (static::DEFAULT_ROLES as $slug => $role) {
            if (!Role::where('slug', $slug)->exists()) {
                Role::create([
                    'slug' => $slug,
                    'name' => $role['name'],
                    'description' => $role['description'],
                    'permissions' => $role['permissions'] === ['*'] ? array_keys(static::ALL) : $role['permissions'],
                    'system' => true,
                ]);
            }
        }
    }
}
