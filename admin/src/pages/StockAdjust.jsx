import { useState } from 'react';
import { api } from '../api';
import { useLoad, useStore } from '../store';
import { Button, Card, Field, Input, Loading, Modal } from '../ui';
import InventoryLedger from './InventoryLedger';

/**
 * The product's own stock history. Only for people allowed to see it, so it
 * is its own component: nothing is asked of the server for anyone else.
 */
function StockHistory({ product }) {
    const { data, loading } = useLoad(`/products/${product.id}/inventory`);

    return (
        <Card title="Stock history" flush>
            {loading || !data ? (
                <Loading />
            ) : data.adjustments.length === 0 ? (
                <p className="p-4 text-subtle">No stock changes yet.</p>
            ) : (
                <InventoryLedger rows={data.adjustments} activities={data.activities} />
            )}
        </Card>
    );
}

/**
 * Stock on a saved product: the numbers, a way to change them with a reason,
 * and the product's own history.
 */
export default function StockAdjust({ product, onChange }) {
    const { can, notify, refresh } = useStore();
    const [changes, setChanges] = useState(0);
    const [open, setOpen] = useState(false);
    const [quantity, setQuantity] = useState('');
    const [reason, setReason] = useState('');
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        setSaving(true);
        setErrors({});

        try {
            const saved = await api.post(`/products/${product.id}/inventory`, { quantity: Number(quantity), reason });

            notify('Stock updated');
            setOpen(false);
            setQuantity('');
            setReason('');
            onChange?.(saved.product);
            refresh?.();
            setChanges((count) => count + 1);
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Card title="Stock" action={can('inventory.adjust') && <Button onClick={() => setOpen(true)}>Adjust</Button>}>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        ['Unavailable', 0],
                        ['Committed', product.committed ?? 0],
                        ['Available', product.stock],
                        ['On hand', (product.stock ?? 0) + (product.committed ?? 0)],
                    ].map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-subtle">{label}</dt>
                            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>
            </Card>

            {can('inventory.history') && <StockHistory key={changes} product={product} />}

            {open && (
                <Modal
                    title="Adjust stock"
                    onClose={() => setOpen(false)}
                    footer={
                        <>
                            <Button onClick={() => setOpen(false)}>Cancel</Button>
                            <Button tone="primary" onClick={submit} disabled={saving}>
                                {saving ? 'Saving' : 'Save'}
                            </Button>
                        </>
                    }
                >
                    <div className="space-y-3">
                        <Field label="Change" hint="Use a minus to take stock away, like -2" error={errors.quantity ?? errors.product}>
                            <Input type="number" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                        </Field>
                        <Field label="Reason" error={errors.reason}>
                            <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Delivery received, damaged, recount" />
                        </Field>
                    </div>
                </Modal>
            )}
        </>
    );
}
