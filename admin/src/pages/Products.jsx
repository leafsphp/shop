import { useMemo, useState } from 'react';
import { ImageIcon, Package, Search } from 'lucide-react';
import { base } from '../api';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Badge, Button, Card, Empty, Input, Loading, Page, Status, Table, Tabs, Td, Th } from '../ui';

export function Thumb({ src, size = 'size-10' }) {
    return src ? (
        <img src={src} alt="" className={`${size} shrink-0 rounded-lg object-cover ring-1 ring-black/10`} />
    ) : (
        <div className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-wash text-neutral-400 ring-1 ring-black/10`}>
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
                            Add product
                        </Button>
                    </>
                )
            }
        >
            <Card flush>
                {loading ? (
                    <Loading />
                ) : products.length === 0 ? (
                    <Empty
                        icon={Package}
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
                        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
                            <Tabs
                                value={status}
                                onChange={setStatus}
                                options={[
                                    { value: 'all', label: 'All' },
                                    { value: 'active', label: 'Active' },
                                    { value: 'archived', label: 'Archived' },
                                ]}
                            />
                            <div className="relative w-full sm:w-64">
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
                                <Input
                                    type="search"
                                    aria-label="Search products"
                                    placeholder="Search products"
                                    className="h-7 pl-8"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                            </div>
                        </div>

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
