import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { api } from '../api';
import { useLoad, useStore } from '../store';
import { Button, Card, Checkbox, Empty, Field, Input, Loading, Modal, Page, Status, Table, Td, Th } from '../ui';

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
            notify(editing.id ? 'Delivery zone saved' : 'Delivery zone added');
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
        notify('Delivery zone deleted');
        setEditing(null);
        reload();
    };

    return (
        <Page
            narrow
            back="/settings"
            title="Shipping and delivery"
            text="Local delivery zones and what each one costs. The rate is added to the order at checkout."
            actions={
                can('settings') && (
                    <Button tone="primary" onClick={() => setEditing(blank)}>
                        Add zone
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
                        title="Add a delivery zone"
                        text="Without zones, delivery is free and goes anywhere. Add one to start charging for it."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Zone</Th>
                                <Th>Note</Th>
                                <Th className="text-right">Rate</Th>
                                <Th>Status</Th>
                            </>
                        }
                    >
                        {zones.map((zone) => (
                            <tr key={zone.id} onClick={() => can('settings') && setEditing({ ...zone, note: zone.note ?? '' })} className="cursor-pointer hover:bg-wash">
                                <Td className="font-semibold">{zone.name}</Td>
                                <Td className="text-subtle">{zone.note}</Td>
                                <Td className="text-right tabular-nums">{zone.fee > 0 ? money(zone.fee) : 'Free'}</Td>
                                <Td>
                                    <Status value={zone.active ? 'active' : 'paused'} />
                                </Td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>

            {editing && (
                <Modal
                    title={editing.id ? 'Edit delivery zone' : 'Add delivery zone'}
                    onClose={() => setEditing(null)}
                    footer={
                        <>
                            {editing.id && (
                                <Button tone="danger" onClick={remove} className="mr-auto">
                                    Delete zone
                                </Button>
                            )}
                            <Button onClick={() => setEditing(null)}>Cancel</Button>
                            <Button tone="primary" onClick={save} disabled={saving}>
                                Save
                            </Button>
                        </>
                    }
                >
                    <Field label="Zone name" error={errors.name}>
                        <Input value={editing.name} onChange={set('name')} placeholder="Osu and Labone" />
                    </Field>
                    <Field label="Rate" error={errors.fee}>
                        <Input type="number" min="0" step="0.01" value={editing.fee} onChange={set('fee')} placeholder="0.00" />
                    </Field>
                    <Field label="Note" hint="Optional. Shown to the customer next to the zone, like how long it takes.">
                        <Input value={editing.note} onChange={set('note')} placeholder="Same day" />
                    </Field>
                    <Checkbox label="Offer this zone at checkout" checked={editing.active} onChange={set('active')} />
                </Modal>
            )}
        </Page>
    );
}
