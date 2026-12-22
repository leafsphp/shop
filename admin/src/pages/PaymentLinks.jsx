import { useState } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { api } from '../api';
import { useLoad, useStore } from '../store';
import { Button, Card, Empty, Field, Input, Loading, Page, Select, Status, Table, Td, Th } from '../ui';

const blank = { title: '', kind: 'amount', amount: '', product_id: '', quantity: 1, single_use: false };

export default function PaymentLinks() {
    const { money, notify } = useStore();
    const { data: links, loading, reload } = useLoad('/payment-links');
    const { data: products } = useLoad('/products');
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState(blank);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) =>
        setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });

    const create = async () => {
        setSaving(true);
        setErrors({});

        try {
            await api.post('/payment-links', {
                title: form.title,
                amount: form.kind === 'amount' ? form.amount : null,
                product_id: form.kind === 'product' ? form.product_id : null,
                quantity: form.quantity,
                single_use: form.single_use,
            });
            setForm(blank);
            setCreating(false);
            notify('Payment link created');
            reload();
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const toggle = async (link) => {
        await api.post(`/payment-links/${link.id}`, { status: link.status === 'active' ? 'disabled' : 'active' });
        reload();
    };

    const copy = async (link) => {
        try {
            await navigator.clipboard.writeText(link.url);
            notify('Link copied');
        } catch {
            window.prompt('Copy this link', link.url);
        }
    };

    return (
        <Page
            title="Payment links"
            text="Share a link, the customer pays on a hosted page, and the order shows up in Orders."
            actions={
                !creating && (
                    <Button tone="primary" onClick={() => setCreating(true)}>
                        New link
                    </Button>
                )
            }
        >
            {creating && (
                <Card title="New payment link" className="mb-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Title" error={errors.title} hint="Shown to the customer. Defaults to the product name.">
                            <Input value={form.title} onChange={set('title')} placeholder="Deposit for wedding cake" />
                        </Field>
                        <Field label="Charge for">
                            <Select value={form.kind} onChange={set('kind')}>
                                <option value="amount">A fixed amount</option>
                                <option value="product">A product</option>
                            </Select>
                        </Field>
                        {form.kind === 'amount' ? (
                            <Field label="Amount" error={errors.amount}>
                                <Input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} placeholder="0.00" />
                            </Field>
                        ) : (
                            <>
                                <Field label="Product" error={errors.product_id ?? errors.amount}>
                                    <Select value={form.product_id} onChange={set('product_id')}>
                                        <option value="">Choose a product</option>
                                        {(products ?? [])
                                            .filter((product) => product.status === 'active')
                                            .map((product) => (
                                                <option key={product.id} value={product.id}>
                                                    {product.name}
                                                    {product.sku ? ` (${product.sku})` : ''}
                                                </option>
                                            ))}
                                    </Select>
                                </Field>
                                <Field label="Quantity">
                                    <Input type="number" min="1" value={form.quantity} onChange={set('quantity')} />
                                </Field>
                            </>
                        )}
                    </div>
                    <label className="mt-4 flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.single_use} onChange={set('single_use')} />
                        Close the link after one payment
                    </label>
                    <div className="mt-5 flex gap-2">
                        <Button tone="primary" onClick={create} disabled={saving}>
                            {saving ? 'Creating' : 'Create link'}
                        </Button>
                        <Button onClick={() => setCreating(false)}>Cancel</Button>
                    </div>
                </Card>
            )}

            <Card flush>
                {loading ? (
                    <Loading />
                ) : !links?.length ? (
                    <Empty
                        icon={Link2}
                        title="No payment links yet"
                        text="Make one for a deposit, a custom order or a single product."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Link</Th>
                                <Th>Status</Th>
                                <Th className="text-right">Price</Th>
                                <Th className="text-right">Paid</Th>
                                <Th className="text-right">Collected</Th>
                                <Th />
                            </>
                        }
                    >
                        {links.map((link) => (
                            <tr key={link.id}>
                                <Td>
                                    <span className="block font-semibold">{link.title}</span>
                                    <span className="block text-[13px] text-subtle">{link.url}</span>
                                </Td>
                                <Td>
                                    <Status value={link.status} />
                                </Td>
                                <Td className="text-right tabular-nums">
                                    {link.product ? money(link.product.price * link.quantity) : money(link.amount)}
                                </Td>
                                <Td className="text-right tabular-nums">{link.payments ?? 0}</Td>
                                <Td className="text-right tabular-nums">{money(link.collected ?? 0)}</Td>
                                <Td className="text-right">
                                    <div className="flex justify-end gap-2">
                                        <Button onClick={() => copy(link)} aria-label="Copy link">
                                            <Copy size={14} />
                                        </Button>
                                        {link.status !== 'paid' && (
                                            <Button onClick={() => toggle(link)}>
                                                {link.status === 'active' ? 'Pause' : 'Reopen'}
                                            </Button>
                                        )}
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
