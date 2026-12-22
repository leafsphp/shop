import { useState } from 'react';
import { Check, Copy, Mail, MessageSquare, Printer, Truck } from 'lucide-react';
import { api } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { Aside, Avatar, Button, Card, Field, Input, Loading, Modal, Page, Select, Status, Textarea } from '../ui';
import { Thumb } from './Products';

const providers = { stripe: 'Stripe', paystack: 'Paystack', cash: 'Cash', terminal: 'Card terminal', transfer: 'Transfer' };

const deliveryStatuses = {
    preparing: 'Preparing',
    ready_for_pickup: 'Ready for pickup',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    failed: 'Delivery failed',
};

export default function Order({ id }) {
    const { meta, money, notify, refresh, can } = useStore();
    const { data: order, loading, setData } = useLoad(`/orders/${id}`);
    const { data: messages, reload: reloadMessages } = useLoad(`/messages?order_id=${id}`);
    const [trackCopied, setTrackCopied] = useState(false);
    const [shipping, setShipping] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [link, setLink] = useState(null);
    const [copied, setCopied] = useState(false);

    if (loading) {
        return (
            <Page title={`Order #${id}`} back="/orders" narrow>
                <Loading />
            </Page>
        );
    }

    if (!order) {
        return (
            <Page title="Order not found" back="/orders" narrow>
                <Card>This order does not exist.</Card>
            </Page>
        );
    }

    const act = async (action, message) => {
        try {
            const updated = await api.post(`/orders/${id}/${action}`, {});

            setData({ ...order, ...updated });
            notify(message);
            refresh();
            reloadMessages();
        } catch (error) {
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        }
    };

    const invoice = async () => {
        try {
            const issued = await api.post('/invoices', { order_id: id });

            window.open(issued.url, '_blank', 'noreferrer');
        } catch (error) {
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        }
    };

    const paymentLink = async () => {
        try {
            const { url } = link ? { url: link } : await api.post(`/orders/${id}/payment-link`, {});

            setLink(url);
            await navigator.clipboard?.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (error) {
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        }
    };

    const open = ['pending', 'paid'].includes(order.status);
    const pending = order.status === 'pending';
    const { customer } = order;

    return (
        <Page
            narrow
            back="/orders"
            title={`Order #${order.id}`}
            badge={<Status value={order.status} />}
            text={`${date(order.created_at, true)} · ${{ admin: 'Created by hand', pos: 'Point of sale', payment_link: 'Payment link' }[order.source] ?? 'Storefront'}`}
            actions={
                <>
                    {order.receipt_url && (
                        <Button onClick={() => window.open(`${order.receipt_url}?print=1`, '_blank', 'noreferrer')}>
                            <Printer size={14} /> Receipt
                        </Button>
                    )}
                    <Button onClick={invoice}>Invoice</Button>
                    {open && (
                        <>
                            {can(pending ? 'orders.write' : 'refunds') && can('orders.write') && (
                                <Button tone="danger" onClick={() => setConfirming(true)}>
                                    Cancel order
                                </Button>
                            )}
                            {can('orders.write') && pending && <Button onClick={() => act('paid', 'Order marked as paid')}>Mark as paid</Button>}
                            {can('orders.write') && (
                                <Button tone="primary" onClick={() => act('complete', 'Order completed')}>
                                    Complete order
                                </Button>
                            )}
                        </>
                    )}
                </>
            }
        >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="min-w-0 space-y-5 lg:col-span-2">
                    <Card title="Items" flush>
                        <ul className="mt-2 divide-y px-5">
                            {order.items.map((item) => (
                                <li key={item.id} className="flex items-center gap-3 py-3">
                                    <Thumb src={item.product?.images?.[0]} />
                                    <div className="min-w-0 flex-1">
                                        {item.product ? (
                                            <Link to={`/products/${item.product_id}`} className="font-semibold hover:underline">
                                                {item.name}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold">{item.name}</span>
                                        )}
                                        <p className="text-subtle">
                                            {money(item.amount)} × {item.quantity}
                                        </p>
                                    </div>
                                    <span className="tabular-nums">{money(item.amount * item.quantity)}</span>
                                </li>
                            ))}
                        </ul>
                        {order.delivery_fee > 0 && (
                            <div className="flex items-center justify-between border-t px-5 py-3">
                                <span>Delivery{order.delivery_zone ? ` (${order.delivery_zone})` : ''}</span>
                                <span className="tabular-nums">{money(order.delivery_fee)}</span>
                            </div>
                        )}
                        <div className="mx-2 mb-2 flex items-center justify-between rounded-xl bg-wash px-4 py-3 text-base font-bold">
                            <span>Total</span>
                            <span className="tabular-nums">{money(order.total)}</span>
                        </div>
                    </Card>

                    <Card
                        title={order.fulfilment === 'pickup' ? 'Pickup' : 'Delivery'}
                        text={order.delivery_status ? deliveryStatuses[order.delivery_status] : undefined}
                        action={
                            open && can('orders.write') && (
                                <Button onClick={() => setShipping(true)} className="-mt-1">
                                    <Truck size={15} /> Add update
                                </Button>
                            )
                        }
                    >
                        {order.shipping_updates.length === 0 ? (
                            <p className="text-subtle">No updates yet. Each one you add is emailed and texted to the customer.</p>
                        ) : (
                            <ol className="mt-1 space-y-5 border-l-2 border-flame/40 pl-5">
                                {[...order.shipping_updates].reverse().map((update) => (
                                    <li key={update.id} className="relative">
                                        <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-flame ring-4 ring-white" />
                                        <p className="font-medium">{deliveryStatuses[update.status] ?? 'Update'}</p>
                                        {update.message && <p>{update.message}</p>}
                                        <p className="text-subtle">
                                            {[
                                                update.courier_name && `Rider ${update.courier_name}${update.courier_phone ? `, ${update.courier_phone}` : ''}`,
                                                update.carrier,
                                                update.tracking_id && `Tracking ${update.tracking_id}`,
                                                update.estimated_delivery_date && `Arrives ${date(update.estimated_delivery_date)}`,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </p>
                                        <p className="text-[13px] text-subtle">{date(update.created_at, true)}</p>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Card>
                </div>

                <div>
                    <Aside title="Payment">
                        <dl className="space-y-1.5">
                            <div className="flex justify-between gap-3">
                                <dt className="text-subtle">Status</dt>
                                <dd className="font-medium">
                                    {pending ? 'Awaiting payment' : ['paid', 'completed'].includes(order.status) ? 'Paid' : 'Not paid'}
                                </dd>
                            </div>
                            {order.payment_provider && (
                                <div className="flex justify-between gap-3">
                                    <dt className="text-subtle">Paid by</dt>
                                    <dd>{providers[order.payment_provider] ?? order.payment_provider}</dd>
                                </div>
                            )}
                            {order.tendered != null && (
                                <div className="flex justify-between gap-3">
                                    <dt className="text-subtle">Cash given</dt>
                                    <dd className="tabular-nums">
                                        {money(order.tendered)}, change {money(order.tendered - order.total)}
                                    </dd>
                                </div>
                            )}
                            {order.payment_reference && (
                                <div className="flex justify-between gap-3">
                                    <dt className="shrink-0 text-subtle">Reference</dt>
                                    <dd className="truncate font-mono text-[13px]" title={order.payment_reference}>
                                        {order.payment_reference}
                                    </dd>
                                </div>
                            )}
                        </dl>

                        {pending && meta?.payments && (
                            <div className="mt-4 space-y-2">
                                <Button onClick={paymentLink} className="w-full">
                                    {copied ? <Check size={15} /> : <Copy size={15} />}
                                    {copied ? 'Link copied' : 'Copy payment link'}
                                </Button>
                                {link && <Input readOnly aria-label="Payment link" value={link} onFocus={(event) => event.target.select()} />}
                                <p className="text-[13px] text-subtle">Send this to the customer so they can pay online.</p>
                            </div>
                        )}

                        {pending && meta && !meta.payments && (
                            <p className="mt-3 text-[13px] text-subtle">
                                Online payments are not set up for this store, so mark the order as paid once the money is in.
                            </p>
                        )}
                    </Aside>

                    <Aside title="Customer">
                        {customer ? (
                            <Link to={`/customers/${customer.id}`} className="-mx-2 flex items-center gap-3 rounded-xl p-2 hover:bg-wash">
                                <Avatar name={customer.name} />
                                <span className="min-w-0">
                                    <span className="block truncate font-semibold">{customer.name}</span>
                                    <span className="block truncate text-subtle">{customer.email || customer.phone}</span>
                                </span>
                            </Link>
                        ) : (
                            <p className="text-subtle">No customer on this order.</p>
                        )}
                    </Aside>

                    <Aside title={order.fulfilment === 'pickup' ? 'Pickup' : 'Delivery address'}>
                        {order.fulfilment === 'pickup' ? (
                            <p className="text-subtle">The customer collects this order from the store.</p>
                        ) : (
                            <p className="whitespace-pre-line text-subtle">{order.address || 'No address given.'}</p>
                        )}
                        {order.delivery_zone && (
                            <p className="mt-2 text-subtle">
                                {order.delivery_zone}, {money(order.delivery_fee)}
                            </p>
                        )}
                        {order.tracking_url && order.fulfilment && (
                            <Button
                                className="mt-3 w-full"
                                onClick={async () => {
                                    await navigator.clipboard?.writeText(order.tracking_url);
                                    setTrackCopied(true);
                                    setTimeout(() => setTrackCopied(false), 2000);
                                }}
                            >
                                {trackCopied ? <Check size={15} /> : <Copy size={15} />}
                                {trackCopied ? 'Link copied' : 'Copy tracking link'}
                            </Button>
                        )}
                    </Aside>

                    {messages?.length > 0 && (
                        <Aside title="Messages sent">
                            <ul className="space-y-2.5">
                                {messages.slice(0, 6).map((message) => (
                                    <li key={message.id} className="flex gap-2.5">
                                        {message.channel === 'sms' ? (
                                            <MessageSquare size={15} className="mt-0.5 shrink-0 text-subtle" />
                                        ) : (
                                            <Mail size={15} className="mt-0.5 shrink-0 text-subtle" />
                                        )}
                                        <span className="min-w-0">
                                            <span className="block truncate">{message.subject || message.body}</span>
                                            <span className={`block text-[13px] ${message.status === 'failed' ? 'text-ember' : 'text-subtle'}`}>
                                                {message.status === 'failed' ? `Failed: ${message.error}` : `To ${message.recipient}`} · {date(message.created_at, true)}
                                            </span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Aside>
                    )}

                    {order.notes && (
                        <Aside title="Notes">
                            <p className="whitespace-pre-line text-subtle">{order.notes}</p>
                        </Aside>
                    )}
                </div>
            </div>

            {shipping && (
                <ShippingModal
                    id={id}
                    pickup={order.fulfilment === 'pickup'}
                    onClose={() => setShipping(false)}
                    onSaved={(updated) => {
                        setData(updated);
                        setShipping(false);
                        notify('Update added');
                        reloadMessages();
                    }}
                />
            )}

            {confirming && (
                <Modal
                    title={`Cancel order #${order.id}?`}
                    onClose={() => setConfirming(false)}
                    footer={
                        <>
                            <Button onClick={() => setConfirming(false)}>Keep order</Button>
                            <Button
                                tone="danger"
                                onClick={() => {
                                    setConfirming(false);
                                    act('cancel', 'Order cancelled');
                                }}
                            >
                                Cancel order
                            </Button>
                        </>
                    }
                >
                    <p>Tracked stock for the items on this order goes back on the shelf. This cannot be undone.</p>
                </Modal>
            )}
        </Page>
    );
}

function ShippingModal({ id, pickup, onClose, onSaved }) {
    const { notify } = useStore();
    const [form, setForm] = useState({
        status: pickup ? 'ready_for_pickup' : 'out_for_delivery',
        message: '',
        courier_name: '',
        courier_phone: '',
        carrier: '',
        tracking_id: '',
        estimated_delivery_date: '',
    });
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

    const save = async () => {
        setSaving(true);

        try {
            onSaved(await api.post(`/orders/${id}/shipping`, form));
        } catch (error) {
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title="Add delivery update"
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button tone="primary" onClick={save} disabled={saving}>
                        Add update
                    </Button>
                </>
            }
        >
            <Field label="Status">
                <Select value={form.status} onChange={set('status')}>
                    {Object.entries(deliveryStatuses).map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </Select>
            </Field>
            <Field label="Message" hint="Optional. Added to the email and the text the customer gets.">
                <Textarea rows={2} value={form.message} onChange={set('message')} placeholder="Arriving before 3pm" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Rider name">
                    <Input value={form.courier_name} onChange={set('courier_name')} />
                </Field>
                <Field label="Rider phone">
                    <Input type="tel" value={form.courier_phone} onChange={set('courier_phone')} />
                </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Carrier">
                    <Input value={form.carrier} onChange={set('carrier')} />
                </Field>
                <Field label="Tracking number">
                    <Input value={form.tracking_id} onChange={set('tracking_id')} />
                </Field>
            </div>
            <Field label="Expected delivery">
                <Input type="date" value={form.estimated_delivery_date} onChange={set('estimated_delivery_date')} />
            </Field>
        </Modal>
    );
}
