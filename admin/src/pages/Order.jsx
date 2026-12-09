import { useState } from 'react';
import { Truck } from 'lucide-react';
import { api } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { Button, Card, Field, Input, Loading, Modal, Page, Status, Textarea } from '../ui';
import { Thumb } from './Products';

export default function Order({ id }) {
    const { money, notify, refresh } = useStore();
    const { data: order, loading, setData } = useLoad(`/orders/${id}`);
    const [shipping, setShipping] = useState(false);
    const [confirming, setConfirming] = useState(false);

    if (loading) {
        return (
            <Page title={`#${id}`} back="/orders" narrow>
                <Card flush>
                    <Loading />
                </Card>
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

    const open = ['pending', 'paid'].includes(order.status);
    const { customer } = order;

    return (
        <Page
            narrow
            back="/orders"
            title={
                <span className="flex items-center gap-2">
                    #{order.id} <Status value={order.status} />
                </span>
            }
            actions={
                open && (
                    <>
                        <Button tone="danger" onClick={() => setConfirming(true)}>
                            Cancel order
                        </Button>
                        {order.status === 'pending' && <Button onClick={() => act('paid', 'Order marked as paid')}>Mark as paid</Button>}
                        <Button tone="primary" onClick={() => act('complete', 'Order completed')}>
                            Complete order
                        </Button>
                    </>
                )
            }
        >
            <p className="-mt-3 mb-5 text-subtle">
                {date(order.created_at, true)} · {order.source === 'admin' ? 'Created by hand' : 'From the storefront'}
            </p>

            <div className="grid gap-4 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    <Card title="Items" flush>
                        <ul className="mt-3 divide-y border-t">
                            {order.items.map((item) => (
                                <li key={item.id} className="flex items-center gap-3 px-4 py-3">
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
                        <div className="flex items-center justify-between border-t px-4 py-3 font-semibold">
                            <span>Total</span>
                            <span className="tabular-nums">{money(order.total)}</span>
                        </div>
                    </Card>

                    <Card
                        title="Shipping"
                        action={
                            open && (
                                <Button onClick={() => setShipping(true)}>
                                    <Truck size={14} /> Add update
                                </Button>
                            )
                        }
                    >
                        {order.shipping_updates.length === 0 ? (
                            <p className="mt-2 text-subtle">No shipping updates yet.</p>
                        ) : (
                            <ol className="mt-3 space-y-4 border-l pl-4">
                                {[...order.shipping_updates].reverse().map((update) => (
                                    <li key={update.id} className="relative">
                                        <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-ink" />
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
                                        <p className="text-xs text-subtle">{date(update.created_at, true)}</p>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card title="Customer">
                        {customer ? (
                            <div className="mt-2 space-y-1">
                                <Link to={`/customers/${customer.id}`} className="font-semibold hover:underline">
                                    {customer.name}
                                </Link>
                                {customer.email && <p className="text-subtle">{customer.email}</p>}
                                {customer.phone && <p className="text-subtle">{customer.phone}</p>}
                            </div>
                        ) : (
                            <p className="mt-2 text-subtle">No customer on this order.</p>
                        )}
                    </Card>

                    <Card title="Delivery address">
                        <p className="mt-2 text-subtle">{order.address || 'No address given.'}</p>
                    </Card>

                    {order.notes && (
                        <Card title="Notes">
                            <p className="mt-2 whitespace-pre-line text-subtle">{order.notes}</p>
                        </Card>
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
