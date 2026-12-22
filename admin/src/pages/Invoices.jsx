import { useState } from 'react';
import { Copy, FileText, Plus, X } from 'lucide-react';
import { api } from '../api';
import { date, useLoad, useStore } from '../store';
import { Button, Card, Empty, Field, Input, Loading, Page, Status, Table, Td, Textarea, Th } from '../ui';

const blank = () => ({ customer_name: '', customer_email: '', notes: '', items: [{ name: '', quantity: 1, amount: '' }] });

export default function Invoices() {
    const { money, notify } = useStore();
    const { data: invoices, loading, reload } = useLoad('/invoices');
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState(blank());
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
    const setLine = (index, key) => (event) =>
        setForm({ ...form, items: form.items.map((line, at) => (at === index ? { ...line, [key]: event.target.value } : line)) });

    const total = form.items.reduce((sum, line) => sum + (Number(line.amount) || 0) * (Number(line.quantity) || 1), 0);

    const create = async () => {
        setSaving(true);
        setErrors({});

        try {
            await api.post('/invoices', form);
            setForm(blank());
            setCreating(false);
            notify('Invoice created');
            reload();
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const markPaid = async (invoice) => {
        await api.post(`/invoices/${invoice.id}/paid`);
        notify('Invoice marked as paid');
        reload();
    };

    const copy = async (invoice) => {
        try {
            await navigator.clipboard.writeText(invoice.url);
            notify('Link copied');
        } catch {
            window.prompt('Copy this link', invoice.url);
        }
    };

    return (
        <Page
            title="Invoices"
            text="Invoices for orders and one-off jobs. Each has a page you can share, print or save as PDF."
            actions={
                !creating && (
                    <Button tone="primary" onClick={() => setCreating(true)}>
                        New invoice
                    </Button>
                )
            }
        >
            {creating && (
                <Card title="New invoice" className="mb-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Customer" error={errors.customer_name}>
                            <Input value={form.customer_name} onChange={set('customer_name')} />
                        </Field>
                        <Field label="Email (optional)">
                            <Input type="email" value={form.customer_email} onChange={set('customer_email')} />
                        </Field>
                    </div>

                    <div className="mt-5 space-y-2">
                        {form.items.map((line, index) => (
                            <div key={index} className="grid grid-cols-[1fr_5rem_7rem_2.25rem] items-center gap-2">
                                <Input placeholder="Description" aria-label="Description" value={line.name} onChange={setLine(index, 'name')} />
                                <Input type="number" min="1" aria-label="Quantity" value={line.quantity} onChange={setLine(index, 'quantity')} />
                                <Input type="number" min="0" step="0.01" aria-label="Price" placeholder="0.00" value={line.amount} onChange={setLine(index, 'amount')} />
                                <Button
                                    aria-label="Remove line"
                                    disabled={form.items.length === 1}
                                    onClick={() => setForm({ ...form, items: form.items.filter((_, at) => at !== index) })}
                                >
                                    <X size={14} />
                                </Button>
                            </div>
                        ))}
                        {errors.items && <p className="text-[13px] text-[#8e1f0b]">{errors.items}</p>}
                        <Button onClick={() => setForm({ ...form, items: [...form.items, { name: '', quantity: 1, amount: '' }] })}>
                            <Plus size={14} /> Add line
                        </Button>
                    </div>

                    <div className="mt-5">
                        <Field label="Notes (optional)">
                            <Textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="Payment details, terms" />
                        </Field>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3">
                        <p className="font-semibold tabular-nums">Total {money(total)}</p>
                        <div className="flex gap-2">
                            <Button onClick={() => setCreating(false)}>Cancel</Button>
                            <Button tone="primary" onClick={create} disabled={saving}>
                                {saving ? 'Creating' : 'Create invoice'}
                            </Button>
                        </div>
                    </div>
                </Card>
            )}

            <Card flush>
                {loading ? (
                    <Loading />
                ) : !invoices?.length ? (
                    <Empty
                        icon={FileText}
                        title="No invoices yet"
                        text="Create one here, or open an order and choose Invoice."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Invoice</Th>
                                <Th>Customer</Th>
                                <Th>Status</Th>
                                <Th className="text-right">Total</Th>
                                <Th />
                            </>
                        }
                    >
                        {invoices.map((invoice) => (
                            <tr key={invoice.id}>
                                <Td>
                                    <span className="block font-semibold">{invoice.number}</span>
                                    <span className="block text-[13px] text-subtle">{date(invoice.issued_at)}</span>
                                </Td>
                                <Td>{invoice.customer_name}</Td>
                                <Td>
                                    <Status value={invoice.status === 'paid' ? 'paid' : 'pending'} />
                                </Td>
                                <Td className="text-right tabular-nums">{money(invoice.total)}</Td>
                                <Td className="text-right">
                                    <div className="flex justify-end gap-2">
                                        <Button onClick={() => copy(invoice)} aria-label="Copy link">
                                            <Copy size={14} />
                                        </Button>
                                        <Button href={invoice.url} target="_blank" rel="noreferrer">
                                            Open
                                        </Button>
                                        {invoice.status !== 'paid' && <Button onClick={() => markPaid(invoice)}>Mark paid</Button>}
                                    </div>
                                </Td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>
        </Page>
    );
}
