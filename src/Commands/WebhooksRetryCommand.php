<?php

namespace Leaf\Shop\Commands;

use Leaf\Sprout\Command;
use Leaf\Shop\Webhooks;

class WebhooksRetryCommand extends Command
{
    protected $signature = 'shop:webhooks:retry';
    protected $description = 'Retry webhook deliveries that failed (up to 5 attempts each)';

    protected function handle(): int
    {
        $this->info(Webhooks::retryFailed() . ' failed webhook deliveries retried');

        return 0;
    }
}
