<?php

namespace Leaf\Shop\Models;

/**
 * A record of every email and text the shop tried to send
 */
class Message extends Model
{
    protected $table = 'shop_messages';

    protected $fillable = ['channel', 'recipient', 'subject', 'body', 'status', 'error', 'event', 'order_id', 'customer_id'];

    /**
     * Keep a record without ever failing the send it describes
     */
    public static function log(array $message): void
    {
        try {
            static::create($message);
        } catch (\Throwable $error) {
            // the table is added by `php leaf shop:migrate`; until then there is nowhere to write
        }
    }
}
