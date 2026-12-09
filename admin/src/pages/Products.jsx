import { useMemo, useState } from 'react';
import { ImageIcon, Package, Search } from 'lucide-react';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Button, Card, Empty, Input, Loading, Page, Status, Table, Tabs, Td, Th } from '../ui';

export function Thumb({ src, size = 'size-9' }) {
    return src ? (
        <img src={src} alt="" className={`${size} shrink-0 rounded-lg border object-cover`} />
    ) : (
        <div className={`${size} flex shrink-0 items-center justify-center rounded-lg border bg-neutral-50 text-neutral-400`}>
            <ImageIcon size={15} />
        </div>
    );
}

export const stockLabel = (product) =>
    product.track_stock ? (product.stock > 0 ? `${product.stock} in stock` : 'Out of stock') : 'Not tracked';

export default function Products() {
    const { money } = useStore();
    const { data: products, loading } = useLoad('/products');
    const [status, setStatus] = useState('all');
    const [search, setSearch] = useState('');

    const shown = useMemo(
        () =>
            (products ?? []).filter(
                (product) =>
                    (status === 'all' || product.status === status) &&
                    product.name.toLowerCase().includes(search.trim().toLowerCase()),
            ),
        [products, status, search],
    );

    return (
        <Page
            title="Products"
            actions={
                <Button tone="primary" to="/products/new">
                    Add product
                </Button>
            }
        >
            <Card flush>
                {loading ? (
                    <Loading />
                ) : products.length === 0 ? (
                    <Empty
                        icon={Package}
                        title="Add your products"
                        text="Start with a name and a price. Photos, stock and categories can follow."
                        action={
                            <Button tone="primary" to="/products/new">
                                Add product
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3 p-3">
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
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                                <Input
                                    type="search"
                                    aria-label="Search products"
                                    placeholder="Search products"
                                    className="pl-8"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                            </div>
                        </div>

                        {shown.length === 0 ? (
                            <Empty title="No products match" text="Try another search or filter." />
                        ) : (
                            <Table
                                head={
                                    <>
                                        <Th>Product</Th>
                                        <Th>Status</Th>
                                        <Th>Inventory</Th>
                                        <Th>Category</Th>
                                        <Th className="text-right">Sold</Th>
                                        <Th className="text-right">Price</Th>
                                    </>
                                }
                            >
                                {shown.map((product) => (
                                    <tr
                                        key={product.id}
                                        tabIndex={0}
                                        onClick={() => navigate(`/products/${product.id}`)}
                                        onKeyDown={(event) => event.key === 'Enter' && navigate(`/products/${product.id}`)}
                                        className="cursor-pointer hover:bg-hover focus:bg-hover focus:outline-none"
                                    >
                                        <Td>
                                            <div className="flex items-center gap-3">
                                                <Thumb src={product.images?.[0]} />
                                                <span className="font-semibold">{product.name}</span>
                                            </div>
                                        </Td>
                                        <Td>
                                            <Status value={product.status} />
                                        </Td>
                                        <Td className={product.track_stock && product.stock < 1 ? 'text-red-700' : 'text-subtle'}>
                                            {stockLabel(product)}
                                        </Td>
                                        <Td className="text-subtle">
                                            {product.categories.map((category) => category.title).join(', ')}
                                        </Td>
                                        <Td className="text-right tabular-nums">{product.units_sold ?? 0}</Td>
                                        <Td className="text-right tabular-nums">{money(product.price)}</Td>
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
