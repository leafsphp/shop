import { useState } from 'react';
import { Check, Copy, Mail, MessageSquare, Printer, Truck } from 'lucide-react';
import { api } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { FulfillmentBadge, PaymentBadge, channel, deliveryMethod, isOpen } from '../status';
import { Aside, Button, Card, Field, Input, Loading, Modal, Page, Row, Rows, Select, Textarea } from '../ui';
import { Thumb } from './Products';

const methods = { stripe: 'Stripe', paystack: 'Paystack', cash: 'Cash', terminal: 'Card terminal', transfer: 'Bank transfer', other: 'Manual' };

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
    const [shipping, setShipping] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [link, setLink] = useState(null);
    const [copied, setCopied] = useState(null);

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
                <Card>There is no order with this number.</Card>
            </Page>
        );
    }

    const fail = (error) => notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');

    const act = async (action, message) => {
        try {
            const updated = await api.post(`/orders/${id}/${action}`, {});

            setData({ ...order, ...updated });
            notify(message);
            refresh();
            reloadMessages();
        } catch (error) {
            fail(error);
        }
    };

    const invoice = async () => {
        try {
            const issued = await api.post('/invoices', { order_id: id });

            window.open(issued.url, '_blank', 'noreferrer');
        } catch (error) {
            fail(error);
        }
    };

    const copy = async (what, text) => {
        await navigator.clipboard?.writeText(text);
        setCopied(what);
        setTimeout(() => setCopied(null), 2000);
    };

    const paymentLink = async () => {
        try {
            const { url } = link ? { url: link } : await api.post(`/orders/${id}/payment-link`, {});

            setLink(url);
            copy('payment', url);
        } catch (error) {
            fail(error);
        }
    };

    const open = isOpen(order);
    const pending = order.status === 'pending';
    const settled = ['paid', 'completed'].includes(order.status);
    const { customer } = order;
    const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = order.total - (order.delivery_fee ?? 0);
    const mayCancel = open && can('orders.write') && can(pending ? 'orders.write' : 'refunds');

    // everything that happened to the order, newest first
    const timeline = [
        ...order.shipping_updates.map((update) => ({
            at: update.created_at,
            seq: update.id,
            key: `update-${update.id}`,
            title: deliveryStatuses[update.status] ?? 'Delivery update',
            lines: [
                update.message,
                update.courier_name && `Rider ${update.courier_name}${update.courier_phone ? `, ${update.courier_phone}` : ''}`,
                [update.carrier, update.tracking_id && `Tracking ${update.tracking_id}`].filter(Boolean).join(' · '),
                update.estimated_delivery_date && `Expected ${date(update.estimated_delivery_date)}`,
            ].filter(Boolean),
        })),
        ...(messages ?? []).map((message) => ({
            at: message.created_at,
            seq: message.id,
            key: `message-${message.id}`,
            icon: message.channel === 'sms' ? MessageSquare : Mail,
            failed: message.status === 'failed',
            title:
                message.status === 'failed'
                    ? `${message.channel === 'sms' ? 'Text' : 'Email'} to ${message.recipient} was not sent`
                    : `${message.channel === 'sms' ? 'Text' : 'Email'} sent to ${message.recipient}`,
            lines: [message.subject || message.body, message.status === 'failed' && message.error].filter(Boolean),
        })),
        { at: order.created_at, seq: -1, key: 'created', title: `Order placed on ${channel(order)}`, lines: [] },
    ].sort((a, b) => new Date(b.at) - new Date(a.at) || b.seq - a.seq);

    return (
        <Page
            narrow
            back="/orders"
            title={`#${order.id}`}
            badge={
                <>
                    <PaymentBadge order={order} />
                    <FulfillmentBadge order={order} />
                </>
            }
            text={`${date(order.created_at, true)} from ${channel(order)}`}
            actions={
                <>
                    {mayCancel && (
                        <Button tone="danger" onClick={() => setConfirming(true)}>
                            Cancel order
                        </Button>
                    )}
                    {can('finance.read', 'orders.write') && <Button onClick={invoice}>Invoice</Button>}
                    {order.receipt_url && (
                        <Button onClick={() => window.open(`${order.receipt_url}?print=1`, '_blank', 'noreferrer')}>
                            <Printer size={14} /> Print receipt
                        </Button>
                    )}
                </>
            }
        >
            <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-4 lg:col-span-2">
                    <Card flush>
                        <header className="flex flex-wrap items-center gap-2 px-4 pt-4">
                            <FulfillmentBadge order={order} />
                            {deliveryMethod(order) && <span className="text-subtle">{deliveryMethod(order)}</span>}
                        </header>
                        <ul className="mx-4 mt-3 divide-y rounded-lg ring-1 ring-line">
                            {order.items.map((item) => (
                                <li key={item.id} className="flex items-center gap-3 p-3">
                                    <Thumb src={item.product?.images?.[0]} size="size-10" />
                                    <div className="min-w-0 flex-1">
                                        {item.product ? (
                                            <Link to={`/products/${item.product_id}`} className="font-medium hover:underline">
                                                {item.name}
                                            </Link>
                                        ) : (
                                            <span className="font-medium">{item.name}</span>
                                        )}
                                        {item.product?.sku && <p className="text-subtle">SKU: {item.product.sku}</p>}
                                    </div>
                                    <span className="whitespace-nowrap text-subtle tabular-nums">
                                        {money(item.amount)} × {item.quantity}
                                    </span>
                                    <span className="w-24 text-right tabular-nums">{money(item.amount * item.quantity)}</span>
                                </li>
                            ))}
                        </ul>
                        <footer className="flex flex-wrap justify-end gap-2 p-4">
                            {open && can('orders.write') && (
                                <>
                                    <Button onClick={() => setShipping(true)}>
                                        <Truck size={14} /> Add delivery update
                                    </Button>
                                    <Button tone="primary" onClick={() => act('complete', 'Order fulfilled')}>
                                        Mark as fulfilled
                                    </Button>
                                </>
                            )}
                        </footer>
                    </Card>

                    <Card flush>
                        <header className="px-4 pt-4">
                            <PaymentBadge order={order} />
                        </header>
                        <div className="mx-4 mt-3 rounded-lg p-3 ring-1 ring-line">
                            <Rows>
                                <Row label="Subtotal" note={`${units} ${units === 1 ? 'item' : 'items'}`}>
                                    {money(subtotal)}
                                </Row>
                                {order.fulfilment === 'delivery' && (
                                    <Row label="Shipping" note={order.delivery_zone ?? 'Local delivery'}>
                                        {money(order.delivery_fee)}
                                    </Row>
                                )}
                                <Row label="Total" strong>
                                    {money(order.total)}
                                </Row>
                                <div className="border-t pt-2">
                                    <Row label={settled ? 'Paid' : 'Balance'} note={settled ? (methods[order.payment_provider] ?? order.payment_provider) : undefined}>
                                        {money(settled || pending ? order.total : 0)}
                                    </Row>
                                </div>
                                {order.tendered != null && (
                                    <Row label="Cash given" note={`Change ${money(order.tendered - order.total)}`}>
                                        {money(order.tendered)}
                                    </Row>
                                )}
                                {order.payment_reference && (
                                    <Row label="Reference" note={order.payment_reference} />
                                )}
                            </Rows>
                        </div>
                        <footer className="flex flex-wrap items-center justify-end gap-2 p-4">
                            {pending && meta && !meta.payments && (
                                <p className="mr-auto text-subtle">Online payments are not set up, so mark the order as paid when the money is in.</p>
                            )}
                            {pending && meta?.payments && can('orders.write') && (
                                <Button onClick={paymentLink}>
                                    {copied === 'payment' ? <Check size={14} /> : <Copy size={14} />}
                                    {copied === 'payment' ? 'Link copied' : 'Copy payment link'}
                                </Button>
                            )}
                            {pending && can('orders.write') && (
                                <Button tone="primary" onClick={() => act('paid', 'Order marked as paid')}>
                                    Mark as paid
                                </Button>
                            )}
                        </footer>
                        {link && (
                            <div className="px-4 pb-4">
                                <Input readOnly aria-label="Payment link" value={link} onFocus={(event) => event.target.select()} />
                            </div>
                        )}
                    </Card>

                    <section>
                        <h2 className="mb-3 px-1 text-sm font-semibold">Timeline</h2>
                        <ol className="space-y-4 border-l-2 border-line pl-5">
                            {timeline.map((event) => (
                                <li key={event.key} className="relative">
                                    <span className={`absolute -left-[26px] top-1.5 size-2.5 rounded-full ring-4 ring-white ${event.failed ? 'bg-ember' : 'bg-[#8a8a8a]'}`} />
                                    <div className="flex items-baseline justify-between gap-3">
                                        <p className={event.failed ? 'text-[#8e1f0b]' : ''}>{event.title}</p>
                                        <time className="shrink-0 text-xs text-subtle">{date(event.at, true)}</time>
                                    </div>
                                    {event.lines.map((line) => (
                                        <p key={line} className="line-clamp-2 text-subtle">
                                            {line}
                                        </p>
                                    ))}
                                </li>
                            ))}
                        </ol>
                    </section>
                </div>

                <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
                    <Aside title="Notes">
                        <p className="whitespace-pre-line text-subtle">{order.notes || 'No notes from customer'}</p>
                    </Aside>

                    <Aside title="Customer">
                        {customer ? (
                            <div className="space-y-3">
                                <Link to={`/customers/${customer.id}`} className="font-medium underline decoration-black/30 underline-offset-2 hover:decoration-ink">
                                    {customer.name}
                                </Link>
                                <div>
                                    <h3 className="mb-1 font-semibold">Contact information</h3>
                                    <p className="text-subtle">{customer.email || 'No email provided'}</p>
                                    <p className="text-subtle">{customer.phone || 'No phone number'}</p>
                                </div>
                                <div>
                                    <h3 className="mb-1 font-semibold">{order.fulfilment === 'pickup' ? 'Pickup' : 'Shipping address'}</h3>
                                    {order.fulfilment === 'pickup' ? (
                                        <p className="text-subtle">Collecting from the store</p>
                                    ) : (
                                        <p className="whitespace-pre-line text-subtle">{order.address || 'No shipping address provided'}</p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <p className="text-subtle">No customer</p>
                        )}
                    </Aside>

                    {order.tracking_url && order.fulfilment && (
                        <Aside title="Tracking page">
                            <p className="mb-3 text-subtle">A page the customer can follow this order on. It is in every delivery email and text.</p>
                            <Button className="w-full" onClick={() => copy('tracking', order.tracking_url)}>
                                {copied === 'tracking' ? <Check size={14} /> : <Copy size={14} />}
                                {copied === 'tracking' ? 'Link copied' : 'Copy tracking link'}
                            </Button>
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
                        notify('Delivery update added');
                        refresh();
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
                                    act('cancel', 'Order canceled');
                                }}
                            >
                                Cancel order
                            </Button>
                        </>
                    }
                >
                    <p>The items on this order are restocked. This can't be undone.</p>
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
                        Save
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
