import { useState } from 'react';
import { Check, Copy, FileText, Mail, Package, PackageCheck, Phone, Printer, ReceiptText, ShoppingCart, Truck } from 'lucide-react';
import { api, base } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { FulfillmentBadge, PaymentBadge, channel, deliveryMethod, fulfillment, isOpen, payment } from '../status';
import { Aside, Avatar, Button, Card, Field, Input, Loading, Modal, Page, Row, Rows, Select, Textarea } from '../ui';
import { Thumb } from './Products';

const methods = {
    stripe: 'Stripe',
    paystack: 'Paystack',
    cash: 'Cash',
    terminal: 'Card terminal',
    transfer: 'Bank transfer',
    other: 'Manual',
};

/** "Today", "Yesterday", or the date */
const dayLabel = (at) => {
    const day = new Date(at);
    const today = new Date();
    const yesterday = new Date(Date.now() - 86400000);

    if (day.toDateString() === today.toDateString()) {
        return 'Today';
    }

    return day.toDateString() === yesterday.toDateString() ? 'Yesterday' : date(at);
};

/** The line above a card: what it holds, and what can be done with it */
function SectionHead({ icon: Icon, title, note, actions }) {
    return (
        <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-wash">
                <Icon size={17} />
            </span>
            <h2 className="text-lg font-semibold">{title}</h2>
            {note && <span className="text-subtle">{note}</span>}
            {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
        </header>
    );
}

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
    const [shipping, setShipping] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [link, setLink] = useState(null);
    const [copied, setCopied] = useState(null);
    const [comment, setComment] = useState('');
    const [posting, setPosting] = useState(false);

    if (loading) {
        return (
            <Page title={`#${id}`} back="/orders">
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    if (!order) {
        return (
            <Page title="Order not found" back="/orders">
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
        } catch (error) {
            fail(error);
        }
    };

    // an invoice is issued once and reused, so printing it twice gives the same number
    const invoice = async () => {
        try {
            const issued = await api.post('/invoices', { order_id: id });

            window.open(`${issued.url}?print=1`, '_blank', 'noreferrer');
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

    // the server keeps the history; here it is only split into days
    const days = [];

    (order.timeline ?? []).forEach((event) => {
        const label = dayLabel(event.at);

        if (days[days.length - 1]?.label !== label) {
            days.push({ label, events: [] });
        }

        days[days.length - 1].events.push(event);
    });

    const post = async () => {
        setPosting(true);

        try {
            const updated = await api.post(`/orders/${id}/comments`, { body: comment });

            setData({ ...order, ...updated });
            setComment('');
        } catch (error) {
            fail(error);
        } finally {
            setPosting(false);
        }
    };

    const fulfilled = fulfillment(order);
    const paid = payment(order);

    return (
        <Page
            back="/orders"
            title={`#${order.id}`}
            headline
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
                    <Button onClick={() => window.open(`${base}/orders/print?ids=${order.id}&print=1`, '_blank', 'noreferrer')}>
                        <Printer size={14} /> Print order
                    </Button>
                    {can('orders.write') && (
                        <Button onClick={invoice}>
                            <FileText size={14} /> {settled ? 'Print invoice' : 'Invoice'}
                        </Button>
                    )}
                    {settled && order.receipt_url && (
                        <Button onClick={() => window.open(`${order.receipt_url}?print=1`, '_blank', 'noreferrer')}>
                            <ReceiptText size={14} /> Print receipt
                        </Button>
                    )}
                </>
            }
        >
            <div className="grid grid-cols-1 gap-x-14 gap-y-10 pt-2 lg:grid-cols-3">
                <div className="min-w-0 space-y-10 lg:col-span-2">
                    <section>
                        <SectionHead
                            icon={fulfilled.label === 'Fulfilled' ? PackageCheck : Package}
                            title={fulfilled.label}
                            note={deliveryMethod(order)}
                            actions={
                                open &&
                                can('orders.write') && (
                                    <>
                                        <Button className="bg-wash shadow-none hover:bg-[#ededed]" onClick={() => setShipping(true)}>
                                            <Truck size={14} /> Add delivery update
                                        </Button>
                                        <Button tone="primary" onClick={() => act('complete', 'Order fulfilled')}>
                                            Mark as fulfilled
                                        </Button>
                                    </>
                                )
                            }
                        />
                        <ul className="divide-y rounded-3xl bg-white px-6 py-1.5 shadow-card">
                            {order.items.map((item) => (
                                <li key={item.id} className="flex items-center gap-4 py-4 text-[15px]">
                                    <Thumb src={item.product?.images?.[0]} size="size-12" />
                                    <div className="min-w-0 flex-1">
                                        {item.product ? (
                                            <Link to={`/products/${item.product_id}`} className="font-medium hover:underline">
                                                {item.name}
                                            </Link>
                                        ) : (
                                            <span className="font-medium">{item.name}</span>
                                        )}
                                        {item.product?.sku && <p className="text-[13px] text-subtle">SKU: {item.product.sku}</p>}
                                    </div>
                                    <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                                        {money(item.amount)} <span className="text-subtle">×</span>
                                        <span className="rounded-md bg-wash px-2 py-0.5 text-sm">{item.quantity}</span>
                                    </span>
                                    <span className="w-28 text-right tabular-nums">{money(item.amount * item.quantity)}</span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section>
                        <SectionHead
                            icon={ReceiptText}
                            title={paid.label}
                            actions={
                                pending &&
                                can('orders.write') && (
                                    <>
                                        {meta?.payments && (
                                            <Button className="bg-wash shadow-none hover:bg-[#ededed]" onClick={paymentLink}>
                                                {copied === 'payment' ? <Check size={14} /> : <Copy size={14} />}
                                                {copied === 'payment' ? 'Link copied' : 'Copy payment link'}
                                            </Button>
                                        )}
                                        <Button tone="primary" onClick={() => act('paid', 'Order marked as paid')}>
                                            Mark as paid
                                        </Button>
                                    </>
                                )
                            }
                        />
                        <div className="rounded-3xl bg-white p-6 text-[15px] shadow-card">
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
                                <div className="mt-4 border-t pt-4">
                                    <Row
                                        label={settled ? 'Paid' : 'Balance'}
                                        note={settled ? (methods[order.payment_provider] ?? order.payment_provider) : undefined}
                                    >
                                        {money(settled || pending ? order.total : 0)}
                                    </Row>
                                </div>
                                {order.tendered != null && (
                                    <Row label="Cash given" note={`Change ${money(order.tendered - order.total)}`}>
                                        {money(order.tendered)}
                                    </Row>
                                )}
                                {order.payment_reference && <Row label="Reference" note={order.payment_reference} />}
                            </Rows>
                            {link && (
                                <div className="pt-4">
                                    <Input readOnly aria-label="Payment link" value={link} onFocus={(event) => event.target.select()} />
                                </div>
                            )}
                        </div>
                        {pending && meta && !meta.payments && (
                            <p className="mt-3 px-1 text-subtle">Online payments are not set up, so mark the order as paid when the money is in.</p>
                        )}
                    </section>

                    <section>
                        <h2 className="mb-4 px-1 text-lg font-semibold">Timeline</h2>

                        {can('orders.write', 'pos.sell') && (
                            <>
                                <div className="relative z-10 overflow-hidden rounded-3xl bg-white shadow-card focus-within:shadow-[0_0_0_2px_var(--color-ink)]">
                                    <div className="flex items-start gap-3 p-4">
                                        <Avatar name={meta?.user || meta?.name} size="size-10" />
                                        <textarea
                                            rows={1}
                                            aria-label="Comment"
                                            placeholder="Leave a comment..."
                                            value={comment}
                                            onChange={(event) => setComment(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && comment.trim()) {
                                                    post();
                                                }
                                            }}
                                            className="min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none [field-sizing:content] placeholder:text-subtle"
                                        />
                                    </div>
                                    <div className="flex justify-end bg-wash px-4 py-2.5">
                                        <Button tone="primary" onClick={post} disabled={posting || !comment.trim()}>
                                            {posting ? 'Posting' : 'Post'}
                                        </Button>
                                    </div>
                                </div>
                                <p className="mt-2 text-right text-[13px] text-subtle">Only you and other staff can see comments</p>
                            </>
                        )}

                        <div className="ml-9 border-l-2 border-line pb-2 pl-8 pt-4">
                            {days.map((day) => (
                                <div key={day.label} className="mb-6 last:mb-0">
                                    <p className="mb-4 text-subtle">{day.label}</p>
                                    <ol className="space-y-5">
                                        {day.events.map((event) => (
                                            <li key={event.key} className="relative text-[15px]">
                                                <span className="absolute -left-[42px] top-0.5 flex size-[18px] items-center justify-center rounded-md bg-[#e4e4e4] ring-4 ring-white">
                                                    <span className={`size-2 rounded-[3px] ${event.failed ? 'bg-ember' : 'bg-ink'}`} />
                                                </span>
                                                <div className="flex items-start justify-between gap-4">
                                                    <div className="min-w-0">
                                                        {event.type === 'comment' ? (
                                                            <>
                                                                <p className="text-subtle">{event.actor || 'Staff'} left a comment</p>
                                                                <p className="mt-1.5 whitespace-pre-line rounded-2xl bg-wash px-4 py-2.5">{event.title}</p>
                                                            </>
                                                        ) : (
                                                            <p className={event.failed ? 'text-[#8e1f0b]' : ''}>{event.title}</p>
                                                        )}
                                                        {event.lines.map((line) => (
                                                            <p key={line} className="line-clamp-2 text-sm text-subtle">
                                                                {line}
                                                            </p>
                                                        ))}
                                                    </div>
                                                    <time className="shrink-0 pt-0.5 text-sm text-subtle">
                                                        {new Date(event.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                                                    </time>
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                <div className="text-[15px] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
                    <Aside>
                        {customer ? (
                            <>
                                <Link to={`/customers/${customer.id}`} className="inline-block text-lg font-semibold hover:underline">
                                    {customer.name}
                                </Link>
                                <ul className="mt-3 space-y-2.5">
                                    {customer.orders_count != null && (
                                        <li className="flex items-center gap-3">
                                            <ShoppingCart size={16} className="shrink-0 text-subtle" />
                                            {customer.orders_count} {customer.orders_count === 1 ? 'order' : 'orders'}
                                        </li>
                                    )}
                                    {customer.email && (
                                        <li className="flex items-center gap-3">
                                            <Mail size={16} className="shrink-0 text-subtle" />
                                            <span className="truncate">{customer.email}</span>
                                        </li>
                                    )}
                                    {customer.phone && (
                                        <li className="flex items-center gap-3">
                                            <Phone size={16} className="shrink-0 text-subtle" />
                                            {customer.phone}
                                        </li>
                                    )}
                                </ul>
                            </>
                        ) : (
                            <p className="text-subtle">No customer</p>
                        )}
                    </Aside>

                    <Aside title="Notes">
                        <p className="whitespace-pre-line text-subtle">{order.notes || 'No notes from customer'}</p>
                    </Aside>

                    <Aside title={order.fulfilment === 'pickup' ? 'Pickup' : 'Shipping address'}>
                        {order.fulfilment === 'pickup' ? (
                            <p>Collecting from the store</p>
                        ) : (
                            <p className={`whitespace-pre-line ${order.address ? '' : 'text-subtle'}`}>{order.address || 'No shipping address provided'}</p>
                        )}
                    </Aside>

                    {order.tracking_url && order.fulfilment && (
                        <Aside title="Tracking page">
                            <p className="mb-3 text-sm text-subtle">A page the customer can follow this order on. It is in every delivery email and text.</p>
                            <Button className="w-full bg-wash shadow-none hover:bg-[#ededed]" onClick={() => copy('tracking', order.tracking_url)}>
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
                    {order.status === 'paid' && (
                        <p className="mt-2">
                            This order was paid. Canceling it does not send the money back: refund the payment yourself, from your payment provider or at the till.
                        </p>
                    )}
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
