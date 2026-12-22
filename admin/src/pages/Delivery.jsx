import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { api } from '../api';
import { useLoad, useStore } from '../store';
import { Button, Card, Checkbox, Empty, Field, Input, Loading, Modal, Page, Table, Td, Th } from '../ui';

const blank = { name: '', fee: '', note: '', active: true };

export default function Delivery() {
    const { money, notify, can } = useStore();
    const { data: zones, loading, reload } = useLoad('/delivery-zones');
    const [editing, setEditing] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) =>
        setEditing({ ...editing, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });

    const save = async () => {
        setSaving(true);
        setErrors({});

        try {
            await api.post(editing.id ? `/delivery-zones/${editing.id}` : '/delivery-zones', editing);
            notify(editing.id ? 'Delivery area saved' : 'Delivery area added');
            setEditing(null);
            reload();
        } catch (error) {
            setErrors(error.errors ?? {});
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        await api.delete(`/delivery-zones/${editing.id}`);
        notify('Delivery area removed');
        setEditing(null);
        reload();
    };

    return (
        <Page
            narrow
            back="/settings"
            title="Delivery areas"
            text="Where you deliver and what each area costs. The fee is added to the order at checkout."
            actions={
                can('settings') && (
                    <Button tone="primary" onClick={() => setEditing(blank)}>
                        Add area
                    </Button>
                )
            }
        >
            <Card flush>
                {loading ? (
                    <Loading />
                ) : zones.length === 0 ? (
                    <Empty
                        icon={MapPin}
                        title="No delivery areas yet"
                        text="Without areas, delivery is free and goes anywhere. Add one to start charging for it."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Area</Th>
                                <Th>Note</Th>
                                <Th className="text-right">Fee</Th>
                                <Th>Offered</Th>
                            </>
                        }
                    >
                        {zones.map((zone) => (
                            <tr key={zone.id} onClick={() => can('settings') && setEditing({ ...zone, note: zone.note ?? '' })} className="cursor-pointer hover:bg-wash">
                                <Td className="font-semibold">{zone.name}</Td>
                                <Td className="text-subtle">{zone.note}</Td>
                                <Td className="text-right tabular-nums">{zone.fee > 0 ? money(zone.fee) : 'Free'}</Td>
                                <Td>{zone.active ? 'Yes' : 'Paused'}</Td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>

            {editing && (
                <Modal
                    title={editing.id ? 'Edit delivery area' : 'Add delivery area'}
                    onClose={() => setEditing(null)}
                    footer={
                        <>
                            {editing.id && (
                                <Button tone="danger" onClick={remove} className="mr-auto">
                                    Remove
                                </Button>
                            )}
                            <Button onClick={() => setEditing(null)}>Cancel</Button>
                            <Button tone="primary" onClick={save} disabled={saving}>
                                Save
                            </Button>
                        </>
                    }
                >
                    <Field label="Area" error={errors.name}>
                        <Input value={editing.name} onChange={set('name')} placeholder="Osu and Labone" />
                    </Field>
                    <Field label="Delivery fee" error={errors.fee}>
                        <Input type="number" min="0" step="0.01" value={editing.fee} onChange={set('fee')} placeholder="0.00" />
                    </Field>
                    <Field label="Note" hint="Optional. Shown to the customer next to the area, like how long it takes.">
                        <Input value={editing.note} onChange={set('note')} placeholder="Same day" />
                    </Field>
                    <Checkbox label="Offer this area at checkout" checked={editing.active} onChange={set('active')} />
                </Modal>
            )}
        </Page>
    );
}
