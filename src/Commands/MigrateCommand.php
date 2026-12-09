<?php

namespace Shop\Commands;

use Leaf\Sprout\Command;
use Shop\Core;

class MigrateCommand extends Command
{
    protected $signature = 'shop:migrate';
    protected $description = 'Create or update the shop tables';

    protected function handle(): int
    {
        foreach (glob(Core::path('database') . '/*.yml') as $file) {
            $name = basename($file, '.yml');

            $this->writeln("> shop migration on <comment>$name</comment>");

            (new \Leaf\Commands\DatabaseMigrationCommand())->createDatabase($file);

            if (!\Leaf\Schema::migrate($file)) {
                $this->error("Could not migrate $name");

                return 1;
            }
        }

        $this->info('Shop tables are up to date (v' . Core::VERSION . ')');

        return 0;
    }
}
