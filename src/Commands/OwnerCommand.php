<?php

namespace Leaf\Shop\Commands;

use Leaf\Sprout\Command;
use Leaf\Shop\Auth;
use Leaf\Shop\Models\Role;
use Leaf\Shop\Models\Staff;
use Leaf\Shop\Permissions;

class OwnerCommand extends Command
{
    protected $signature = 'shop:owner
        {email : The email the owner signs in with}
        {--name= : Their name}
        {--password= : Their password. Leave out to be asked for it}';

    protected $description = 'Create an owner account for a standalone store, or reset its password';

    protected function handle(): int
    {
        $email = strtolower(trim((string) $this->argument('email')));

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Enter an email address');

            return 1;
        }

        $password = (string) ($this->option('password') ?: $this->secret('Password: '));

        if (strlen($password) < Auth::MIN_PASSWORD) {
            $this->error('Use at least ' . Auth::MIN_PASSWORD . ' characters');

            return 1;
        }

        Permissions::seed();

        $staff = Staff::where('user_id', $email)->first();

        if ($staff) {
            $staff->update([
                'password' => Auth::hash($password),
                'role_id' => Role::where('slug', 'owner')->first()->id,
                'failed_logins' => 0,
                'locked_until' => null,
            ]);

            $this->info("$email is an owner, with a new password");

            return 0;
        }

        Auth::createOwner((string) ($this->option('name') ?: ''), $email, $password);

        $this->info("$email can now sign in as an owner");

        return 0;
    }

    /**
     * Ask for a password without showing it as it is typed
     */
    protected function secret(string $prompt): string
    {
        fwrite(STDOUT, $prompt);

        $hidden = stream_isatty(STDIN) && @shell_exec('stty -echo 2>/dev/null') !== false;
        $value = rtrim((string) fgets(STDIN), "\r\n");

        if ($hidden) {
            @shell_exec('stty echo 2>/dev/null');
            fwrite(STDOUT, PHP_EOL);
        }

        return $value;
    }
}
