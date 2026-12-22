<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Auth;
use Leaf\Shop\Core;
use Leaf\Shop\Models\Role;
use Leaf\Shop\Models\Staff;
use Leaf\Shop\Permissions;

/**
 * The people who can open the admin and the role each one holds.
 *
 * `user_id` is the id Leaf Auth gives the person, so the guard and the role
 * line up. A store with no staff yet treats everyone the guard lets in as owner.
 */
class StaffController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        Permissions::seed();

        return response()->json([
            'staff' => Staff::with('role')->oldest()->get(),
            'roles' => Role::oldest()->get(),
            'me' => Permissions::user(),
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

        // the first person added is the one setting things up, so they must stay an owner
        if (Staff::count() === 0) {
            Permissions::seed();

            $me = Permissions::user();
            $owner = Role::where('slug', 'owner')->first();

            // with nobody identified there is no one to keep as owner, and a team
            // without an owner locks every person out of the admin
            if (!$me && (!$owner || $data['role_id'] !== (int) $owner->id)) {
                return $this->invalid([
                    'role_id' => 'The first person on the team must be an owner. Shoply cannot tell who is signed in, so set `user` in config/shop.php or add an owner first',
                ]);
            }

            if ($me && (string) $me['id'] !== $data['user_id'] && $owner) {
                Staff::create([
                    'user_id' => (string) $me['id'],
                    'name' => $me['name'] ?? null,
                    'email' => $me['email'] ?? null,
                    'role_id' => $owner->id,
                ]);
            }
        }

        if (Core::config('standalone')) {
            $data['password'] = Auth::hash((string) $this->password());
        }

        $staff = Staff::create($data);
        Permissions::reset();

        return response()->json($staff->load('role'), 201);
    }

    public function update($id)
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        $staff = Staff::find($id);

        if (!$staff) {
            return $this->notFound('Staff member');
        }

        $data = $this->fields();

        if ($errors = $this->check($data, (int) $staff->id)) {
            return $this->invalid($errors);
        }

        if ($this->losesLastOwner($staff, $data['role_id'])) {
            return $this->invalid(['role_id' => 'The store needs at least one owner']);
        }

        if (Core::config('standalone') && $this->password() !== null) {
            $data['password'] = Auth::hash($this->password());
            $data['failed_logins'] = 0;
            $data['locked_until'] = null;
        }

        $staff->update($data);
        Permissions::reset();

        return response()->json($staff->load('role'));
    }

    public function destroy($id)
    {
        if ($denied = $this->authorize('staff.manage')) {
            return $denied;
        }

        $staff = Staff::find($id);

        if (!$staff) {
            return $this->notFound('Staff member');
        }

        if ($this->losesLastOwner($staff, null)) {
            return $this->invalid(['staff' => 'The store needs at least one owner']);
        }

        $staff->delete();
        Permissions::reset();

        return response()->json(['deleted' => true]);
    }

    protected function fields(): array
    {
        $input = request()->get(['user_id', 'name', 'email', 'role_id'], false);

        // standalone staff sign in to Shoply itself, so the email is who they are
        if (Core::config('standalone')) {
            $email = strtolower(trim((string) ($input['email'] ?? '')));

            return [
                'user_id' => $email,
                'name' => trim((string) ($input['name'] ?? '')) ?: null,
                'email' => $email ?: null,
                'role_id' => (int) ($input['role_id'] ?? 0),
            ];
        }

        return [
            'user_id' => trim((string) ($input['user_id'] ?? '')),
            'name' => trim((string) ($input['name'] ?? '')) ?: null,
            'email' => trim((string) ($input['email'] ?? '')) ?: null,
            'role_id' => (int) ($input['role_id'] ?? 0),
        ];
    }

    protected function check(array $data, ?int $ignore = null): array
    {
        $errors = [];

        if (Core::config('standalone')) {
            $errors = Auth::problems((string) $data['email'], $this->password(), $ignore, $ignore === null);

            if (!Role::find($data['role_id'])) {
                $errors['role_id'] = 'Pick a role';
            }

            return $errors;
        }

        if ($data['user_id'] === '') {
            $errors['user_id'] = 'Enter the user id from your app';
        } else {
            $taken = Staff::where('user_id', $data['user_id']);

            if ($ignore) {
                $taken->where('id', '!=', $ignore);
            }

            if ($taken->exists()) {
                $errors['user_id'] = 'This person is already on the team';
            }
        }

        if ($data['email'] && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'That email does not look right';
        }

        if (!Role::find($data['role_id'])) {
            $errors['role_id'] = 'Pick a role';
        }

        return $errors;
    }

    /**
     * The password typed for a standalone account, if one was
     */
    protected function password(): ?string
    {
        $password = request()->get('password', false);

        return is_string($password) && $password !== '' ? $password : null;
    }

    /**
     * Would this change leave the store without an owner?
     */
    protected function losesLastOwner(Staff $staff, ?int $newRoleId): bool
    {
        $owner = Role::where('slug', 'owner')->first();

        if (!$owner || (int) $staff->role_id !== (int) $owner->id || $newRoleId === (int) $owner->id) {
            return false;
        }

        return Staff::where('role_id', $owner->id)->count() <= 1;
    }
}
