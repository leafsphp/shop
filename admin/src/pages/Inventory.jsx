import { useState } from 'react';
import { History } from 'lucide-react';
import { useLoad } from '../store';
import { Button, Card, Empty, Field, Input, Loading, Page, Select } from '../ui';
import InventoryLedger from './InventoryLedger';

const blank = { product_id: '', activity: '', user: '', from: '', to: '' };

export default function Inventory() {
    const [filters, setFilters] = useState(blank);
    const [page, setPage] = useState(1);

    const params = Object.entries({ ...filters, page }).filter(([, value]) => value !== '' && value !== 1);
    const query = new URLSearchParams(params).toString();
    const { data, loading } = useLoad(`/inventory${query ? `?${query}` : ''}`);
    const { data: products } = useLoad('/products');

    const set = (key) => (event) => {
        setPage(1);
        setFilters({ ...filters, [key]: event.target.value });
    };

    const list = Array.isArray(products) ? products : (products?.products ?? []);
    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;
    const filtered = Object.values(filters).some(Boolean);

    return (
        <Page title="Inventory" text="Adjustment history: every change to your stock, from orders, the point of sale and your staff.">
            <Card>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <Field label="Product">
                        <Select value={filters.product_id} onChange={set('product_id')}>
                            <option value="">All products</option>
                            {list.map((product) => (
                                <option key={product.id} value={product.id}>
                                    {product.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="Type">
                        <Select value={filters.activity} onChange={set('activity')}>
                            <option value="">All types</option>
                            {Object.entries(data?.activities ?? {}).map(([key, label]) => (
                                <option key={key} value={key}>
                                    {label}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="Created by">
                        <Input value={filters.user} onChange={set('user')} placeholder="Name, POS, Import" />
                    </Field>
                    <Field label="From">
                        <Input type="date" value={filters.from} onChange={set('from')} />
                    </Field>
                    <Field label="To">
                        <Input type="date" value={filters.to} onChange={set('to')} />
                    </Field>
                </div>
            </Card>

            <div className="mt-4">
                {loading || !data ? (
                    <Loading />
                ) : data.adjustments.length === 0 ? (
                    <Empty
                        icon={History}
                        title={filtered ? 'Nothing matches' : 'No adjustments yet'}
                        text={filtered ? 'Try fewer filters.' : 'Stock changes show up here as they happen.'}
                        action={filtered && <Button onClick={() => setFilters(blank)}>Clear filters</Button>}
                    />
                ) : (
                    <Card flush>
                        <InventoryLedger rows={data.adjustments} activities={data.activities} showProduct />
                        {pages > 1 && (
                            <div className="flex items-center justify-between border-t p-3">
                                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                                    Previous
                                </Button>
                                <span className="text-subtle">
                                    Page {page} of {pages}
                                </span>
                                <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>
                                    Next
                                </Button>
                            </div>
                        )}
                    </Card>
                )}
            </div>
        </Page>
    );
}
