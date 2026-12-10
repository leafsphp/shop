import { useState } from 'react';
import { Check, Copy, Truck } from 'lucide-react';
import { api } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { Aside, Avatar, Button, Card, Field, Input, Loading, Modal, Page, Status, Textarea } from '../ui';
import { Thumb } from './Products';

const providers = { stripe: 'Stripe', paystack: 'Paystack' };

export default function Order({ id }) {
    const { meta, money, notify, refresh, can } = useStore();
    const { data: order, loading, setData } = useLoad(`/orders/${id}`);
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
                        <div className="mx-2 mb-2 flex items-center justify-between rounded-xl bg-wash px-4 py-3 text-base font-bold">
                            <span>Total</span>
                            <span className="tabular-nums">{money(order.total)}</span>
                        </div>
                    </Card>

                    <Card
                        title="Shipping"
                        action={
                            open && (
                                <Button onClick={() => setShipping(true)} className="-mt-1">
                                    <Truck size={15} /> Add update
                                </Button>
                            )
                        }
                    >
                        {order.shipping_updates.length === 0 ? (
                            <p className="text-subtle">No shipping updates yet.</p>
                        ) : (
                            <ol className="mt-1 space-y-5 border-l-2 border-flame/40 pl-5">
                                {[...order.shipping_updates].reverse().map((update) => (
                                    <li key={update.id} className="relative">
                                        <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-flame ring-4 ring-white" />
                                        <p className="font-medium">{update.message || 'Shipping update'}</p>
                                        <p className="text-subtle">
                                            {[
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
                                    <dt className="text-subtle">Provider</dt>
                                    <dd>{providers[order.payment_provider] ?? order.payment_provider}</dd>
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

                    <Aside title="Delivery address">
                        <p className="text-subtle">{order.address || 'No address given.'}</p>
                    </Aside>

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
                    onClose={() => setShipping(false)}
                    onSaved={(updated) => {
                        setData(updated);
                        setShipping(false);
                        notify('Shipping update added');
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

function ShippingModal({ id, onClose, onSaved }) {
    const [form, setForm] = useState({ message: '', carrier: '', tracking_id: '', estimated_delivery_date: '' });
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

    const save = async () => {
        setSaving(true);

        try {
            onSaved(await api.post(`/orders/${id}/shipping`, form));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title="Add shipping update"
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
            <Field label="Message">
                <Textarea rows={3} value={form.message} onChange={set('message')} placeholder="Your order is on its way" />
            </Field>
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
