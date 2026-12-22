import { useMemo, useState } from 'react';
import { ImageIcon, Plus, Search, Tag } from 'lucide-react';
import { base } from '../api';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Badge, Button, Card, Empty, Loading, Page, Stats, Status, Table, Td, Th, Toolbar } from '../ui';

export function Thumb({ src, size = 'size-10' }) {
    return src ? (
        <img src={src} alt="" className={`${size} shrink-0 rounded-[10px] object-cover ring-1 ring-black/10`} />
    ) : (
        <div className={`${size} flex shrink-0 items-center justify-center rounded-[10px] bg-wash text-neutral-400`}>
            <ImageIcon size={15} />
        </div>
    );
}

export const stockLabel = (product) =>
    product.track_stock ? `${product.stock} in stock` : 'Inventory not tracked';

export default function Products() {
    const { money, can } = useStore();
    const { data: products, loading } = useLoad('/products');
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
                can('products.write') && (
                    <>
                        <Button onClick={() => window.open(`${base}/labels?ids=${shown.filter((product) => product.status === 'active').map((product) => product.id).join(',')}`, '_blank', 'noreferrer')}>
                            Print labels
                        </Button>
                        <Button to="/import">Import</Button>
                        <Button tone="primary" to="/products/new">
                            <Plus size={15} className="-ml-1" /> Product
                        </Button>
                    </>
                )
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
                                    <>
                                        <Th>Product</Th>
                                        <Th>Status</Th>
                                        <Th>Inventory</Th>
                                        <Th>Category</Th>
                                        <Th className="text-right">Price</Th>
                                        <Th className="text-right">Sold</Th>
                                    </>
                                }
                            >
                                {shown.map((product) => (
                                    <tr
                                        key={product.id}
                                        tabIndex={0}
                                        onClick={() => navigate(`/products/${product.id}`)}
                                        onKeyDown={(event) => event.key === 'Enter' && navigate(`/products/${product.id}`)}
                                        className="cursor-pointer hover:bg-wash focus:bg-wash focus:outline-none"
                                    >
                                        <Td>
                                            <div className="flex items-center gap-3">
                                                <Thumb src={product.images?.[0]} />
                                                <span className="font-semibold">{product.name}</span>
                                                {product.price_tiers?.length > 0 && <Badge tone="info">Quantity prices</Badge>}
                                            </div>
                                        </Td>
                                        <Td>
                                            <Status value={product.status} />
                                        </Td>
                                        <Td className={product.track_stock && product.stock < 1 ? 'text-[#8e1f0b]' : 'text-subtle'}>
                                            {stockLabel(product)}
                                        </Td>
                                        <Td className="text-subtle">
                                            {product.categories.map((category) => category.title).join(', ')}
                                        </Td>
                                        <Td className="text-right tabular-nums">{money(product.price)}</Td>
                                        <Td className="text-right tabular-nums text-subtle">{product.units_sold ?? 0}</Td>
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
