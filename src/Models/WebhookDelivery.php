<?php

namespace Leaf\Shop\Models;

/**
 * One attempt-tracked delivery of an event to a webhook endpoint
 */
class WebhookDelivery extends Model
{
    protected $table = 'shop_webhook_deliveries';

    protected $fillable = [
        'uuid',
        'endpoint',
        'event',
        'payload',
        'status',
        'attempts',
        'response_code',
        'response_body',
        'last_attempt_at',
    ];
}
