<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\Role;
use Leaf\Shop\Models\Staff;
use Leaf\Shop\Permissions;

/**
 * Roles are named bundles of permissions. The owner role is fixed.
 */
class RolesController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        Permissions::seed();

        $roles = Role::oldest()->get()->map(function ($role) {
            $role->staff_count = Staff::where('role_id', $role->id)->count();

            return $role;
        });

        return response()->json([
            'roles' => $roles,
            'permissions' => Permissions::ALL,
        ]);
    }

    public function store()
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        $data = $this->fields();

        if ($errors = $this->check($data)) {
            return $this->invalid($errors);
        }

        $data['slug'] = $this->slug($data['name']);
        $data['system'] = false;

        return response()->json(Role::create($data), 201);
    }

    public function update($id)
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        $role = Role::find($id);

        if (!$role) {
            return $this->notFound('Role');
        }

        if ($role->slug === 'owner') {
            return $this->invalid(['role' => 'The owner role always has every permission']);
        }

        $data = $this->fields();

        if ($errors = $this->check($data, (int) $role->id)) {
            return $this->invalid($errors);
        }

        $role->update($data);
        Permissions::reset();

        return response()->json($role);
    }

    public function destroy($id)
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        $role = Role::find($id);

        if (!$role) {
            return $this->notFound('Role');
        }

        if ($role->slug === 'owner') {
            return $this->invalid(['role' => 'The owner role cannot be deleted']);
        }

        if (Staff::where('role_id', $role->id)->exists()) {
            return $this->invalid(['role' => 'Move the staff on this role to another role first']);
        }

        $role->delete();

        return response()->json(['deleted' => true]);
    }

    protected function fields(): array
    {
        $input = request()->get(['name', 'description', 'permissions'], false);

        return [
            'name' => trim((string) ($input['name'] ?? '')),
            'description' => trim((string) ($input['description'] ?? '')) ?: null,
            'permissions' => Permissions::clean($this->listing($input['permissions'] ?? [])),
        ];
    }

    protected function check(array $data, ?int $ignore = null): array
    {
        $errors = [];

        if ($data['name'] === '') {
            $errors['name'] = 'Give the role a name';
        } else {
            $taken = Role::where('slug', $this->slug($data['name']));

            if ($ignore) {
                $taken->where('id', '!=', $ignore);
            }

            if ($taken->exists()) {
                $errors['name'] = 'There is already a role with this name';
            }
        }

        return $errors;
    }

    protected function slug(string $name): string
    {
        return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-') ?: 'role';
    }
}
