<?php

namespace Leaf\Shop\Commands;

use Leaf\Sprout\Command;
use Leaf\Shop\Core;

class MigrateCommand extends Command
{
    protected $signature = 'shop:migrate';
    protected $description = 'Create or update the Shoply tables';

    protected function handle(): int
    {
        foreach (glob(Core::path('database') . '/*.yml') as $file) {
            $name = basename($file, '.yml');

            $this->writeln("> Shoply migration on <comment>$name</comment>");

            (new \Leaf\Commands\DatabaseMigrationCommand())->createDatabase($file);

            if (!\Leaf\Schema::migrate($file)) {
                $this->error("Could not migrate $name");

                return 1;
            }
        }

        \Leaf\Shop\Permissions::seed();

        if ($held = \Leaf\Shop\Services\Inventory::backfill()) {
            $this->writeln("> Counted the stock held by open orders on <comment>$held</comment> " . ($held === 1 ? 'product' : 'products'));
        }

        // counter sales used to stay open after payment; the customer left with the goods, so close them
        $closed = \Leaf\Shop\Models\Order::where('source', 'pos')->where('status', 'paid')->update(['status' => 'completed']);

        if ($closed) {
            $this->writeln("> Closed <comment>$closed</comment> paid counter " . ($closed === 1 ? 'sale' : 'sales'));
        }

        $this->info('Shoply tables are up to date (v' . Core::VERSION . ')');

        if (Core::config('standalone') && !\Leaf\Shop\Auth::hasAccounts()) {
            $this->writeln('<comment>This standalone store has no owner yet.</comment> Create one with: php leaf shop:owner you@example.com');
        }

        if (!Core::guarded()) {
            $this->writeln('<comment>No guard is set in config/shop.php.</comment> The admin only opens in debug mode until you add one.');
        }

        return 0;
    }
}
