<?php

namespace Counter\Commands;

use Leaf\Sprout\Command;
use Counter\Core;

class MigrateCommand extends Command
{
    protected $signature = 'counter:migrate';
    protected $description = 'Create or update the Counter tables';

    protected function handle(): int
    {
        foreach (glob(Core::path('database') . '/*.yml') as $file) {
            $name = basename($file, '.yml');

            $this->writeln("> Counter migration on <comment>$name</comment>");

            (new \Leaf\Commands\DatabaseMigrationCommand())->createDatabase($file);

            if (!\Leaf\Schema::migrate($file)) {
                $this->error("Could not migrate $name");

                return 1;
            }
        }

        $this->info('Counter tables are up to date (v' . Core::VERSION . ')');

        return 0;
    }
}
