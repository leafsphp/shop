import { useState } from 'react';
import { Mail, MessageSquare, Send } from 'lucide-react';
import { api } from '../api';
import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { FulfillmentBadge, PaymentBadge } from '../status';
import { Aside, Button, Card, Field, Input, Loading, Modal, Page, Tabs, Textarea } from '../ui';

export default function Customer({ id }) {
    const { money, can } = useStore();
    const { data: customer, loading } = useLoad(`/customers/${id}`);
    const { data: messages, reload } = useLoad(`/messages?customer_id=${id}`);
    const [writing, setWriting] = useState(false);

    if (loading) {
        return (
            <Page title="Customer" back="/customers">
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    if (!customer) {
        return (
            <Page title="Customer not found" back="/customers">
                <Card>This customer does not exist.</Card>
            </Page>
        );
    }

    const place = [customer.address, customer.city, customer.country].filter(Boolean).join(', ');
    const reachable = customer.email || customer.phone;
    const spent = customer.orders.filter((order) => ['paid', 'completed'].includes(order.status)).reduce((sum, order) => sum + order.total, 0);

    return (
        <Page
            title={customer.name}
            text={place}
            back="/customers"
            headline
            actions={
                reachable &&
                can('orders.write') && (
                    <Button tone="primary" onClick={() => setWriting(true)}>
                        <Send size={14} /> Send message
                    </Button>
                )
            }
        >
            <div className="grid grid-cols-1 gap-x-14 gap-y-8 pt-1 lg:grid-cols-3">
                <div className="min-w-0 space-y-8 lg:col-span-2">
                    <div>
                        <dl className="grid grid-cols-3 gap-4 px-1 text-[15px]">
                            {[
                                ['Amount spent', money(spent)],
                                ['Orders', customer.orders.length],
                                ['Customer since', date(customer.created_at)],
                            ].map(([label, value]) => (
                                <div key={label}>
                                    <dt className="text-subtle">{label}</dt>
                                    <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>

                    <section>
                        <h2 className="mb-3 px-1 text-[15px] font-semibold">Orders</h2>
                        {customer.orders.length === 0 ? (
                            <p className="px-1 text-subtle">This customer hasn't placed any orders.</p>
                        ) : (
                            <ul className="divide-y overflow-hidden rounded-3xl bg-white shadow-card">
                                {customer.orders.map((order) => (
                                    <li key={order.id}>
                                        <Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-6 py-3.5 text-[15px] hover:bg-wash">
                                            <span className="font-semibold">#{order.id}</span>
                                            <span className="min-w-0 truncate text-subtle">{date(order.created_at)}</span>
                                            <span className="ml-auto flex shrink-0 gap-1.5">
                                                <PaymentBadge order={order} />
                                                <FulfillmentBadge order={order} />
                                            </span>
                                            <span className="w-24 shrink-0 text-right tabular-nums">{money(order.total)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section>
                        <h2 className="mb-1 px-1 text-[15px] font-semibold">Timeline</h2>
                        <p className="mb-4 px-1 text-subtle">Every email and text the store has sent this customer.</p>
                        {!messages?.length ? (
                            <p className="px-1 text-subtle">No messages sent yet.</p>
                        ) : (
                            <ul className="space-y-5 px-1">
                                {messages.map((message) => (
                                    <li key={message.id} className="flex gap-3.5">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-wash text-subtle">
                                            {message.channel === 'sms' ? <MessageSquare size={15} /> : <Mail size={15} />}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            {message.subject && <p className="font-medium">{message.subject}</p>}
                                            <p className="line-clamp-2 text-subtle">{message.body}</p>
                                            <p className={`text-[13px] ${message.status === 'failed' ? 'text-[#8e1f0b]' : 'text-subtle'}`}>
                                                {message.status === 'failed' ? `Failed: ${message.error}` : `Sent to ${message.recipient}`} ·{' '}
                                                {date(message.created_at, true)}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>

                <div className="text-[15px] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
                    <Aside title="Contact information">
                        <p>{customer.email || <span className="text-subtle">No email provided</span>}</p>
                        <p>{customer.phone || <span className="text-subtle">No phone number</span>}</p>
                    </Aside>

                    <Aside title="Default address">
                        <p className={place ? '' : 'text-subtle'}>{place || 'No address provided'}</p>
                    </Aside>

                    {customer.notes && (
                        <Aside title="Notes">
                            <p className="whitespace-pre-line text-subtle">{customer.notes}</p>
                        </Aside>
                    )}
                </div>
            </div>

            {writing && (
                <MessageModal
                    customer={customer}
                    onClose={() => setWriting(false)}
                    onSent={() => {
                        setWriting(false);
                        reload();
                    }}
                />
            )}
        </Page>
    );
}

function MessageModal({ customer, onClose, onSent }) {
    const { meta, notify } = useStore();
    const [channel, setChannel] = useState(customer.phone && meta?.channels?.sms ? 'sms' : 'email');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [errors, setErrors] = useState({});
    const [sending, setSending] = useState(false);

    // why a channel cannot be used right now, in the owner's words
    const blocked = {
        email: !customer.email ? 'This customer has no email address.' : !meta?.channels?.email ? 'Email is not set up for this store yet.' : null,
        sms: !customer.phone ? 'This customer has no phone number.' : !meta?.channels?.sms ? 'SMS is not set up for this store yet.' : null,
    }[channel];

    const send = async () => {
        setSending(true);
        setErrors({});

        try {
            await api.post(`/customers/${customer.id}/message`, {
                channel,
                subject,
                body,
            });
            notify(channel === 'sms' ? 'Text sent' : 'Email sent');
            onSent();
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        } finally {
            setSending(false);
        }
    };

    return (
        <Modal
            title={`Message ${customer.name}`}
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button tone="primary" onClick={send} disabled={sending || Boolean(blocked)}>
                        {sending ? 'Sending' : channel === 'sms' ? 'Send text' : 'Send email'}
                    </Button>
                </>
            }
        >
            <Tabs
                value={channel}
                onChange={setChannel}
                options={[
                    { value: 'sms', label: 'SMS' },
                    { value: 'email', label: 'Email' },
                ]}
            />
            {blocked ? (
                <p className="text-subtle">{blocked}</p>
            ) : (
                <>
                    <p className="text-subtle">To {channel === 'sms' ? customer.phone : customer.email}</p>
                    {channel === 'email' && (
                        <Field label="Subject" error={errors.subject}>
                            <Input value={subject} onChange={(event) => setSubject(event.target.value)} />
                        </Field>
                    )}
                    <Field
                        label="Message"
                        error={errors.body ?? errors.channel}
                        hint={channel === 'sms' ? `${body.length} characters. One text holds 160.` : undefined}
                    >
                        <Textarea rows={channel === 'sms' ? 3 : 6} value={body} onChange={(event) => setBody(event.target.value)} />
                    </Field>
                </>
            )}
        </Modal>
    );
}
