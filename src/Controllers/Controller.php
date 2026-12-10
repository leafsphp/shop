<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Core;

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
