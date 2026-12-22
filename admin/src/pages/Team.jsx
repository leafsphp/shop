import { useState } from 'react';
import { Users } from 'lucide-react';
import { api } from '../api';
import { useLoad, useStore } from '../store';
import { Button, Card, Checkbox, Empty, Field, Input, Loading, Page, Select, Table, Td, Th } from '../ui';

const blankStaff = { user_id: '', name: '', email: '', role_id: '', password: '' };
const blankRole = { name: '', description: '', permissions: [] };

function Staff() {
    const { notify, meta } = useStore();
    const { data, loading, reload } = useLoad('/staff');
    const [form, setForm] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

    const start = (person) => {
        setErrors({});
        setForm(
            person
                ? { id: person.id, user_id: person.user_id, name: person.name ?? '', email: person.email ?? '', role_id: person.role_id, password: '' }
                : { ...blankStaff, user_id: data?.staff?.length ? '' : String(data?.me?.id ?? ''), name: data?.staff?.length ? '' : (data?.me?.name ?? ''), role_id: data?.staff?.length ? '' : (data?.roles?.find((role) => role.slug === 'owner')?.id ?? '') },
        );
    };

    const save = async () => {
        setSaving(true);
        setErrors({});

        try {
            await api.post(form.id ? `/staff/${form.id}` : '/staff', form);
            setForm(null);
            notify(form.id ? 'Changes saved' : 'Person added');
            reload();
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (person) => {
        try {
            await api.delete(`/staff/${person.id}`);
            notify('Person removed');
            reload();
        } catch (error) {
            notify(error.errors?.staff ?? error.message, 'error');
        }
    };

    if (loading || !data) {
        return <Loading />;
    }

    return (
        <>
            {data.staff.length === 0 && (
                <p className="mb-4 max-w-2xl text-sm text-subtle">
                    Nobody is on the team yet, so everyone your app lets into the admin is treated as an owner. Add yourself first as an owner, then add the rest of your staff.
                </p>
            )}

            {form && (
                <Card title={form.id ? 'Edit person' : 'Add a person'} className="mb-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        {meta?.standalone ? (
                            <Field label="Email" error={errors.email} hint="They sign in with this">
                                <Input type="email" autoComplete="off" value={form.email} onChange={set('email')} />
                            </Field>
                        ) : (
                            <Field label="User id" error={errors.user_id} hint="The id your app's sign-in gives this person">
                                <Input value={form.user_id} onChange={set('user_id')} />
                            </Field>
                        )}
                        <Field label="Role" error={errors.role_id}>
                            <Select value={form.role_id} onChange={set('role_id')}>
                                <option value="">Pick a role</option>
                                {data.roles.map((role) => (
                                    <option key={role.id} value={role.id}>
                                        {role.name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Name" error={errors.name}>
                            <Input value={form.name} onChange={set('name')} />
                        </Field>
                        {meta?.standalone ? (
                            <Field
                                label={form.id ? 'New password' : 'Password'}
                                error={errors.password}
                                hint={form.id ? 'Leave empty to keep the one they have' : 'At least 8 characters. Share it with them yourself'}
                            >
                                <Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
                            </Field>
                        ) : (
                            <Field label="Email" error={errors.email}>
                                <Input type="email" value={form.email} onChange={set('email')} />
                            </Field>
                        )}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button onClick={() => setForm(null)}>Cancel</Button>
                        <Button tone="primary" onClick={save} disabled={saving}>
                            {saving ? 'Saving' : 'Save'}
                        </Button>
                    </div>
                </Card>
            )}

            {data.staff.length === 0 ? (
                <Card>
                    <Empty
                        icon={Users}
                        title="No staff yet"
                        text="Add the people who run your store and give each one a role."
                        action={
                            <Button tone="primary" onClick={() => start(null)}>
                                Add yourself as owner
                            </Button>
                        }
                    />
                </Card>
            ) : (
                <Card flush>
                    <Table
                        head={
                            <>
                                <Th>Person</Th>
                                <Th>{meta?.standalone ? 'Signs in with' : 'User id'}</Th>
                                <Th>Role</Th>
                                <Th />
                            </>
                        }
                    >
                        {data.staff.map((person) => (
                            <tr key={person.id} className="border-t border-line">
                                <Td>
                                    <span className="block font-medium">{person.name || 'No name'}</span>
                                    {person.email && <span className="block text-[13px] text-subtle">{person.email}</span>}
                                </Td>
                                <Td>{person.user_id}</Td>
                                <Td>{person.role?.name}</Td>
                                <Td className="text-right">
                                    <div className="flex justify-end gap-2">
                                        <Button onClick={() => start(person)}>Edit</Button>
                                        <Button tone="danger" onClick={() => remove(person)}>
                                            Remove
                                        </Button>
                                    </div>
                                </Td>
                            </tr>
                        ))}
                    </Table>
                </Card>
            )}

            {!form && data.staff.length > 0 && (
                <div className="mt-4">
                    <Button tone="primary" onClick={() => start(null)}>
                        Add a person
                    </Button>
                </div>
            )}

            {meta?.role && <p className="mt-4 text-[13px] text-subtle">You are signed in as {meta.role}.</p>}
        </>
    );
}

function Roles() {
    const { notify } = useStore();
    const { data, loading, reload } = useLoad('/roles');
    const [form, setForm] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const toggle = (key) =>
        setForm({
            ...form,
            permissions: form.permissions.includes(key) ? form.permissions.filter((item) => item !== key) : [...form.permissions, key],
        });

    const save = async () => {
        setSaving(true);
        setErrors({});

        try {
            await api.post(form.id ? `/roles/${form.id}` : '/roles', form);
            setForm(null);
            notify(form.id ? 'Role saved' : 'Role created');
            reload();
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.errors?.role ?? error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (role) => {
        try {
            await api.delete(`/roles/${role.id}`);
            notify('Role deleted');
            reload();
        } catch (error) {
            notify(error.errors?.role ?? error.message, 'error');
        }
    };

    if (loading || !data) {
        return <Loading />;
    }

    return (
        <>
            {form && (
                <Card title={form.id ? `Edit ${form.name}` : 'New role'} className="mb-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Name" error={errors.name}>
                            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                        </Field>
                        <Field label="Description">
                            <Input value={form.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                        </Field>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {Object.entries(data.permissions).map(([key, text]) => (
                            <Checkbox key={key} label={text} hint={key} checked={form.permissions.includes(key)} onChange={() => toggle(key)} />
                        ))}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button onClick={() => setForm(null)}>Cancel</Button>
                        <Button tone="primary" onClick={save} disabled={saving}>
                            {saving ? 'Saving' : 'Save'}
                        </Button>
                    </div>
                </Card>
            )}

            <Card flush>
                <Table
                    head={
                        <>
                            <Th>Role</Th>
                            <Th>Can</Th>
                            <Th className="text-right">People</Th>
                            <Th />
                        </>
                    }
                >
                    {data.roles.map((role) => (
                        <tr key={role.id} className="border-t border-line align-top">
                            <Td>
                                <span className="block font-medium">{role.name}</span>
                                {role.description && <span className="block text-[13px] text-subtle">{role.description}</span>}
                            </Td>
                            <Td className="whitespace-normal">
                                {role.slug === 'owner' ? 'Everything' : role.permissions.length ? role.permissions.join(', ') : 'Nothing yet'}
                            </Td>
                            <Td className="text-right">{role.staff_count}</Td>
                            <Td className="text-right">
                                {role.slug !== 'owner' && (
                                    <div className="flex justify-end gap-2">
                                        <Button onClick={() => { setErrors({}); setForm({ id: role.id, name: role.name, description: role.description ?? '', permissions: role.permissions }); }}>
                                            Edit
                                        </Button>
                                        {!role.system && (
                                            <Button tone="danger" onClick={() => remove(role)}>
                                                Delete
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </Td>
                        </tr>
                    ))}
                </Table>
            </Card>

            {!form && (
                <div className="mt-4">
                    <Button tone="primary" onClick={() => { setErrors({}); setForm({ ...blankRole }); }}>
                        New role
                    </Button>
                </div>
            )}
        </>
    );
}

export default function Team() {
    const [tab, setTab] = useState('staff');

    return (
        <Page title="Users and permissions" text="Manage what your staff can see or do in your store. Each person gets a role, and a role is a set of permissions." back="/settings" narrow>
            <div className="mb-4 flex gap-2">
                <Button tone={tab === 'staff' ? 'primary' : 'secondary'} onClick={() => setTab('staff')}>
                    Staff
                </Button>
                <Button tone={tab === 'roles' ? 'primary' : 'secondary'} onClick={() => setTab('roles')}>
                    Roles
                </Button>
            </div>
            {tab === 'staff' ? <Staff /> : <Roles />}
        </Page>
    );
}
