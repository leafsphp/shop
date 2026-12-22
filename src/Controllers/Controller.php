<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;
use Leaf\Shop\Permissions;
use Leaf\Shop\Timeline;

/**
 * Base for every admin API controller: nothing runs for a visitor
 * the guard turns away.
 */
abstract class Controller
{
    public function __construct()
    {
        if (!Core::guarded() && !Core::unguarded()) {
            response()->exit(['error' => 'The admin is locked until a guard is set in config/shop.php'], 403);
        }

        if (!Core::allowed()) {
            response()->exit(['error' => 'Unauthenticated'], 401);
        }

        if (!Permissions::role()) {
            response()->exit(['error' => 'You have not been given a role in this store yet'], 403);
        }

        // whatever this request does to an order is recorded against this person
        Timeline::actor(Permissions::actor());
    }

    /**
     * Turn the request away unless the person's role has one of these permissions.
     *
     * This ends the request. response()->json() sends its output and returns
     * nothing, so a check that only returned it would let the handler carry on.
     */
    protected function authorize(string ...$permissions)
    {
        if (Permissions::can(...$permissions)) {
            return null;
        }

        response()->exit([
            'error' => 'Your role does not allow this',
            'needs' => $permissions,
        ], 403);
    }

    protected function notFound(string $what)
    {
        return response()->json(['error' => "$what not found"], 404);
    }

    protected function invalid(array $errors)
    {
        return response()->json(['errors' => $errors], 422);
    }

    /**
     * Read a true/false field that may arrive as JSON or as form text
     */
    protected function flag($value, bool $default = false): bool
    {
        return $value === null ? $default : filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    /**
     * Read a list that may arrive as a JSON array or as JSON text in a form
     */
    protected function listing($value): array
    {
        if (is_string($value)) {
            $value = json_decode($value, true);
        }

        return is_array($value) ? $value : [];
    }
}
