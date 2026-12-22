import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { api } from '../api';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { priceFor } from '../pricing';
import { Aside, Button, Card, Field, Input, Loading, Page, Select, Textarea } from '../ui';
import { Thumb, stockLabel } from './Products';

export default function NewOrder() {
    const { money, notify, refresh } = useStore();
    const { data: products, loading } = useLoad('/products?status=active');
    const [lines, setLines] = useState([]);
    const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
    const { data: zones } = useLoad('/delivery-zones');
    const [method, setMethod] = useState('');
    const [zoneId, setZoneId] = useState('');
    const [address, setAddress] = useState('');
    const [notes, setNotes] = useState('');
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const find = (id) => products.find((product) => product.id === id);
    const available = (products ?? []).filter(
        (product) => !lines.some((line) => line.product_id === product.id) && (!product.track_stock || product.stock > 0),
    );
    const offered = (zones ?? []).filter((zone) => zone.active);
    const zone = offered.find((item) => item.id === Number(zoneId));
    const fee = method === 'delivery' ? Number(zone?.fee ?? 0) : 0;
    const subtotal = lines.reduce((sum, line) => sum + priceFor(find(line.product_id), line.quantity) * line.quantity, 0);
    const total = subtotal + fee;

    const change = (id, by) =>
        setLines(
            lines.map((line) => {
                if (line.product_id !== id) {
                    return line;
                }

                const product = find(id);
                const limit = product.track_stock ? product.stock : Infinity;

                return { ...line, quantity: Math.min(limit, Math.max(1, line.quantity + by)) };
            }),
        );

    const setField = (key) => (event) => setCustomer({ ...customer, [key]: event.target.value });

    const save = async () => {
        setSaving(true);
        setErrors({});

        try {
            const delivery = method ? { method, zone_id: zoneId || undefined, address } : undefined;
            const order = await api.post('/orders', { customer, items: lines, address, notes, delivery });

            notify('Order created');
            refresh();
            navigate(`/orders/${order.id}`);
        } catch (error) {
            setErrors(error.errors ?? {});
        } finally {
            setSaving(false);
        }
    };

    return (
        <Page
            narrow
            back="/orders"
            title="Create order"
            text="For a sale made in person, over the phone or in a chat."
            actions={
                <Button tone="primary" onClick={save} disabled={saving}>
                    {saving ? 'Creating' : 'Create order'}
                </Button>
            }
        >
            <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-4 lg:col-span-2">
                    <Card title="Products">
                        {loading ? (
                            <Loading />
                        ) : (
                            <div className="mt-3 space-y-3">
                                <Select
                                    aria-label="Add a product"
                                    value=""
                                    onChange={(event) =>
                                        setLines([...lines, { product_id: Number(event.target.value), quantity: 1 }])
                                    }
                                >
                                    <option value="" disabled>
                                        {available.length ? 'Add a product' : 'No more products to add'}
                                    </option>
                                    {available.map((product) => (
                                        <option key={product.id} value={product.id}>
                                            {product.name} ({money(product.price)})
                                        </option>
                                    ))}
                                </Select>

                                {errors.items && <p className="text-[13px] text-[#8e1f0b]">{errors.items}</p>}

                                {lines.length > 0 && (
                                    <ul className="divide-y rounded-xl ring-1 ring-black/10">
                                        {lines.map((line) => {
                                            const product = find(line.product_id);

                                            return (
                                                <li key={line.product_id} className="flex items-center gap-3 p-3">
                                                    <Thumb src={product.images?.[0]} />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate font-semibold">{product.name}</p>
                                                        <p className="text-subtle">
                                                            {stockLabel(product)}
                                                            {priceFor(product, line.quantity) < product.price ? ` · ${money(priceFor(product, line.quantity))} each at this quantity` : ''}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center overflow-hidden rounded-full shadow-button">
                                                        <button
                                                            type="button"
                                                            aria-label="One less"
                                                            onClick={() => change(product.id, -1)}
                                                            className="flex size-7 items-center justify-center hover:bg-hover"
                                                        >
                                                            <Minus size={13} />
                                                        </button>
                                                        <span className="w-7 text-center tabular-nums">{line.quantity}</span>
                                                        <button
                                                            type="button"
                                                            aria-label="One more"
                                                            onClick={() => change(product.id, 1)}
                                                            className="flex size-7 items-center justify-center hover:bg-hover"
                                                        >
                                                            <Plus size={13} />
                                                        </button>
                                                    </div>
                                                    <span className="w-24 text-right tabular-nums">
                                                        {money(priceFor(product, line.quantity) * line.quantity)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        aria-label={`Remove ${product.name}`}
                                                        onClick={() => setLines(lines.filter((item) => item !== line))}
                                                        className="flex size-7 items-center justify-center rounded-lg text-subtle hover:bg-black/5"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}

                                {fee > 0 && (
                                    <div className="flex justify-between pt-1 text-subtle">
                                        <span>Delivery ({zone.name})</span>
                                        <span className="tabular-nums">{money(fee)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between pt-1 font-semibold">
                                    <span>Total</span>
                                    <span className="tabular-nums">{money(total)}</span>
                                </div>
                            </div>
                        )}
                    </Card>

                    <Card title="Notes">
                        <div className="mt-3">
                            <Textarea aria-label="Notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
                        </div>
                    </Card>
                </div>

                <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
                    <Aside title="Customer">
                        <div className="space-y-3">
                            <Field label="Name" error={errors.customer}>
                                <Input value={customer.name} onChange={setField('name')} />
                            </Field>
                            <Field label="Email" error={errors.contact}>
                                <Input type="email" value={customer.email} onChange={setField('email')} />
                            </Field>
                            <Field label="Phone">
                                <Input type="tel" value={customer.phone} onChange={setField('phone')} />
                            </Field>
                        </div>
                    </Aside>

                    <Aside title="Shipping and delivery">
                        <div className="space-y-3">
                            <Field label="Delivery method" error={errors.delivery}>
                                <Select value={method} onChange={(event) => setMethod(event.target.value)}>
                                    <option value="">Not set</option>
                                    <option value="pickup">Pickup in store</option>
                                    <option value="delivery">Local delivery</option>
                                </Select>
                            </Field>
                            {method === 'delivery' && offered.length > 0 && (
                                <Field label="Delivery zone">
                                    <Select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>
                                        <option value="" disabled>
                                            Select a zone
                                        </option>
                                        {offered.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.name} ({item.fee > 0 ? money(item.fee) : 'free'})
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            )}
                            {method !== 'pickup' && (
                                <Field label="Shipping address">
                                    <Textarea rows={3} value={address} onChange={(event) => setAddress(event.target.value)} />
                                </Field>
                            )}
                        </div>
                    </Aside>
                </div>
            </div>
        </Page>
    );
}
