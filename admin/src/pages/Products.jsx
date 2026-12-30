import { useMemo, useState } from 'react';
import { ImageIcon, Plus, Search, Tag } from 'lucide-react';
import { api, base } from '../api';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Badge, Button, Card, Empty, Loading, Page, RowCheck, Stats, Status, Table, Td, Th, Toolbar } from '../ui';

export function Thumb({ src, size = 'size-10' }) {
    return src ? (
        <img src={src} alt="" className={`${size} shrink-0 rounded-lg object-cover ring-1 ring-black/10`} />
    ) : (
        <div className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-wash text-neutral-400`}>
            <ImageIcon size={15} />
        </div>
    );
}

export const stockLabel = (product) =>
    product.track_stock ? `${product.stock} in stock` : 'Inventory not tracked';

export default function Products() {
    const { money, can, notify } = useStore();
    const { data: products, loading, reload } = useLoad('/products');
    const [picked, setPicked] = useState(() => new Set());
    const [working, setWorking] = useState(false);
    const [status, setStatus] = useState('all');
    const [search, setSearch] = useState('');

    const shown = useMemo(
        () =>
            (products ?? []).filter(
                (product) =>
                    (status === 'all' || product.status === status) &&
                    [product.name, product.sku, product.barcode].some((value) =>
                        (value ?? '').toLowerCase().includes(search.trim().toLowerCase()),
                    ),
            ),
        [products, status, search],
    );

    // only what is on screen can be acted on, so a filter never hides a picked row
    const chosen = shown.filter((product) => picked.has(product.id));
    const ids = chosen.map((product) => product.id).join(',');

    const pick = (id, on) =>
        setPicked((previous) => {
            const next = new Set(previous);

            on ? next.add(id) : next.delete(id);

            return next;
        });

    const pickAll = (on) => setPicked(on ? new Set(shown.map((product) => product.id)) : new Set());

    const change = async (rows, send, done) => {
        setWorking(true);

        try {
            for (const product of rows) {
                await send(product);
            }

            notify(`${rows.length} ${rows.length === 1 ? 'product' : 'products'} ${done}`);
            setPicked(new Set());
        } catch (error) {
            notify(error.message, 'error');
        } finally {
            setWorking(false);
            reload();
        }
    };

    const figures = useMemo(() => {
        const all = products ?? [];
        const tracked = all.filter((product) => product.track_stock && product.status === 'active');

        return [
            { label: 'Active products', value: all.filter((product) => product.status === 'active').length },
            { label: 'Out of stock', value: tracked.filter((product) => product.stock < 1).length },
            { label: 'Items in stock', value: tracked.reduce((sum, product) => sum + Math.max(product.stock, 0), 0) },
            { label: 'Items sold', value: all.reduce((sum, product) => sum + (product.units_sold ?? 0), 0) },
        ];
    }, [products]);

    return (
        <Page
            title="Products"
            actions={
                <>
                    {can('products.write') && (
                        <Button onClick={() => window.open(`${base}/labels?ids=${shown.filter((product) => product.status === 'active').map((product) => product.id).join(',')}`, '_blank', 'noreferrer')}>
                            Print labels
                        </Button>
                    )}
                    {can('products.write') && <Button to="/import">Import</Button>}
                    {products?.length > 0 && (
                        <Button href={`${base}/api/export/shopify`} download>
                            Export
                        </Button>
                    )}
                    {can('products.write') && (
                        <Button tone="primary" to="/products/new">
                            <Plus size={15} className="-ml-1" /> Product
                        </Button>
                    )}
                </>
            }
        >
            <Card bare>
                {loading ? (
                    <Loading />
                ) : products.length === 0 ? (
                    <Empty
                        icon={Tag}
                        title="Add your products"
                        text="Start by stocking your store with products your customers will love."
                        action={
                            <Button tone="primary" to="/products/new">
                                Add product
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <Stats period="All time" items={figures} />
                        <Toolbar
                            views={[
                                { value: 'all', label: 'All' },
                                { value: 'active', label: 'Active' },
                                { value: 'archived', label: 'Archived' },
                            ]}
                            view={status}
                            onView={setStatus}
                            search={search}
                            onSearch={setSearch}
                        />

                        {shown.length === 0 ? (
                            <Empty icon={Search} title="No products found" text="Try changing the filters or search term." />
                        ) : (
                            <Table
                                head={
                                    chosen.length > 0 ? (
                                        <th colSpan={7} className="rounded-xl bg-wash py-1 pl-2 pr-3 text-left">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <RowCheck
                                                    checked={chosen.length === shown.length}
                                                    mixed={chosen.length < shown.length}
                                                    onChange={pickAll}
                                                    label="Select all products"
                                                />
                                                <span className="mr-2 text-[13px] font-medium">{chosen.length} selected</span>
                                                <Button onClick={() => window.open(`${base}/labels?ids=${ids}`, '_blank', 'noreferrer')}>Print labels</Button>
                                                <Button href={`${base}/api/export/shopify?ids=${ids}`} download>
                                                    Export
                                                </Button>
                                                {can('products.write') && chosen.some((product) => product.status === 'active') && (
                                                    <Button
                                                        disabled={working}
                                                        onClick={() =>
                                                            change(
                                                                chosen.filter((product) => product.status === 'active'),
                                                                (product) => api.delete(`/products/${product.id}`),
                                                                'archived',
                                                            )
                                                        }
                                                    >
                                                        Archive
                                                    </Button>
                                                )}
                                                {can('products.write') && chosen.some((product) => product.status !== 'active') && (
                                                    <Button
                                                        disabled={working}
                                                        onClick={() =>
                                                            change(
                                                                chosen.filter((product) => product.status !== 'active'),
                                                                (product) => api.post(`/products/${product.id}/unarchive`),
                                                                'set as active',
                                                            )
                                                        }
                                                    >
                                                        Set as active
                                                    </Button>
                                                )}
                                            </div>
                                        </th>
                                    ) : (
                                        <>
                                            <Th className="w-10 !py-1 !pl-2 !pr-0">
                                                <RowCheck checked={false} onChange={pickAll} label="Select all products" />
                                            </Th>
                                            <Th className="!pl-2">Product</Th>
                                            <Th>Status</Th>
                                            <Th>Inventory</Th>
                                            <Th>Category</Th>
                                            <Th className="text-right">Price</Th>
                                            <Th className="text-right">Sold</Th>
                                        </>
                                    )
                                }
                            >
                                {shown.map((product) => (
                                    <tr
                                        key={product.id}
                                        tabIndex={0}
                                        onClick={() => navigate(`/products/${product.id}`)}
                                        onKeyDown={(event) => event.key === 'Enter' && event.target === event.currentTarget && navigate(`/products/${product.id}`)}
                                        className={`cursor-pointer hover:bg-wash focus:bg-wash focus:outline-none ${picked.has(product.id) ? 'bg-wash' : ''}`}
                                    >
                                        <Td className="w-10 !py-1 !pl-2 !pr-0">
                                            <RowCheck
                                                checked={picked.has(product.id)}
                                                onChange={(on) => pick(product.id, on)}
                                                label={`Select ${product.name}`}
                                            />
                                        </Td>
                                        <Td className="!py-2 !pl-2">
                                            <div className="flex items-center gap-3">
                                                <Thumb src={product.images?.[0]} size="size-8" />
                                                <span className="font-medium">{product.name}</span>
                                                {product.price_tiers?.length > 0 && <Badge tone="info">Quantity prices</Badge>}
                                            </div>
                                        </Td>
                                        <Td className="!py-2">
                                            <Status value={product.status} />
                                        </Td>
                                        <Td className={`!py-2 ${product.track_stock && product.stock <= 5 ? 'text-[#c5280c]' : ''}`}>{stockLabel(product)}</Td>
                                        <Td className="!py-2">{product.categories.map((category) => category.title).join(', ')}</Td>
                                        <Td className="!py-2 text-right tabular-nums">{money(product.price)}</Td>
                                        <Td className="!py-2 text-right tabular-nums">{product.units_sold ?? 0}</Td>
                                    </tr>
                                ))}
                            </Table>
                        )}
                    </>
                )}
            </Card>
        </Page>
    );
}
