import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Printer, X } from 'lucide-react';
import { api, base } from '../api';
import { Link, navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import StockAdjust from './StockAdjust';
import { Aside, Button, Card, Checkbox, Field, Input, Loading, Page, Status, Textarea } from '../ui';

const blank = {
    name: '',
    sku: '',
    barcode: '',
    description: '',
    price: '',
    track_stock: false,
    stock: 0,
    physical: true,
    is_featured: false,
};

export default function ProductForm({ id }) {
    const { money, notify, refresh } = useStore();
    const { data, loading } = useLoad(id ? `/products/${id}` : '/categories');
    const { data: allCategories } = useLoad('/categories');

    const [form, setForm] = useState(blank);
    const [categories, setCategories] = useState([]);
    const [categoryDraft, setCategoryDraft] = useState('');
    const [tiers, setTiers] = useState([]);
    const [kept, setKept] = useState([]);
    const [files, setFiles] = useState([]);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const picker = useRef(null);

    const product = id ? data?.product : null;

    useEffect(() => {
        if (!product) {
            return;
        }

        setForm({
            name: product.name,
            sku: product.sku ?? '',
            barcode: product.barcode ?? '',
            description: product.description ?? '',
            price: product.price,
            track_stock: product.track_stock,
            stock: product.stock,
            physical: product.physical,
            is_featured: product.is_featured,
        });
        setCategories(product.categories.map((category) => category.title));
        setTiers(product.price_tiers ?? []);
        setKept(product.images ?? []);
        setFiles([]);
    }, [product]);

    const set = (key) => (event) =>
        setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });

    const addCategory = (title) => {
        const clean = title.trim();

        if (clean && !categories.includes(clean)) {
            setCategories([...categories, clean]);
        }

        setCategoryDraft('');
    };

    const save = async () => {
        setSaving(true);
        setErrors({});

        const body = new FormData();

        // stock on a saved product only changes through Adjust, which asks for a reason
        Object.entries(form).forEach(([key, value]) => key === 'stock' && id || body.append(key, value));
        body.append('categories', JSON.stringify(categories));
        body.append('price_tiers', JSON.stringify(tiers.filter((tier) => tier.min !== '' && tier.price !== '')));
        body.append('existing_images', JSON.stringify(kept));
        files.forEach((file) => body.append('images[]', file));

        try {
            const saved = await api.post(id ? `/products/${id}` : '/products', body);

            notify(id ? 'Product saved' : 'Product added');
            refresh();

            if (id) {
                setTiers(saved.price_tiers ?? []);
                setKept(saved.images ?? []);
                setFiles([]);
            } else {
                navigate(`/products/${saved.id}`);
            }
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        const result = await api.delete(`/products/${id}`);

        notify(result.archived ? 'Product archived' : 'Product deleted');
        refresh();
        navigate('/products');
    };

    const unarchive = async () => {
        await api.post(`/products/${id}/unarchive`);
        notify('Product is active again');
        navigate('/products');
    };

    if (id && loading) {
        return (
            <Page title="Product" back="/products" narrow>
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    if (id && !product) {
        return (
            <Page title="Product not found" back="/products" narrow>
                <Card>This product no longer exists.</Card>
            </Page>
        );
    }

    const suggestions = (allCategories ?? [])
        .map((category) => category.title)
        .filter((title) => !categories.includes(title));

    return (
        <Page
            narrow
            back="/products"
            title={product ? product.name : 'Add product'}
            badge={product && <Status value={product.status} />}
            actions={
                <>
                    {product?.status === 'archived' && <Button onClick={unarchive}>Unarchive</Button>}
                    {product?.status === 'active' && (
                        <Button tone="danger" onClick={remove}>
                            {product.units_sold > 0 ? 'Archive' : 'Delete'}
                        </Button>
                    )}
                    <Button tone="primary" onClick={save} disabled={saving}>
                        {saving ? 'Saving' : 'Save'}
                    </Button>
                </>
            }
        >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="min-w-0 space-y-5 lg:col-span-2">
                    <Card>
                        <div className="space-y-4">
                            <Field label="Name" error={errors.name}>
                                <Input value={form.name} onChange={set('name')} placeholder="Short sleeve t-shirt" />
                            </Field>
                            <Field label="Description">
                                <Textarea rows={5} value={form.description} onChange={set('description')} />
                            </Field>
                        </div>
                    </Card>

                    <Card title="Photos">
                        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
                            {kept.map((url) => (
                                <Photo key={url} src={url} onRemove={() => setKept(kept.filter((item) => item !== url))} />
                            ))}
                            {files.map((file, index) => (
                                <Photo
                                    key={`${file.name}-${index}`}
                                    src={URL.createObjectURL(file)}
                                    onRemove={() => setFiles(files.filter((_, at) => at !== index))}
                                />
                            ))}
                            <button
                                type="button"
                                onClick={() => picker.current.click()}
                                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-neutral-300 text-subtle hover:bg-wash"
                            >
                                <ImagePlus size={18} />
                                <span className="text-xs font-medium">Add photo</span>
                            </button>
                        </div>
                        <input
                            ref={picker}
                            type="file"
                            accept="image/*"
                            multiple
                            hidden
                            onChange={(event) => {
                                setFiles([...files, ...event.target.files]);
                                event.target.value = '';
                            }}
                        />
                    </Card>

                    <Card title="Pricing">
                        <div className="mt-3 max-w-xs">
                            <Field label="Price" error={errors.price}>
                                <Input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="0.00" />
                            </Field>
                        </div>

                        <div className="mt-5 border-t pt-4">
                            <p className="font-medium">Quantity prices</p>
                            <p className="text-subtle">For wholesale buyers. Someone who buys this many or more pays the lower price for each one.</p>

                            {tiers.length > 0 && (
                                <ul className="mt-3 space-y-2">
                                    {tiers.map((tier, index) => (
                                        <li key={index} className="flex items-end gap-2">
                                            <div className="w-32">
                                                <Field label={index === 0 ? 'From quantity' : undefined}>
                                                    <Input
                                                        type="number"
                                                        min="2"
                                                        aria-label="From quantity"
                                                        value={tier.min}
                                                        onChange={(event) => setTiers(tiers.map((item, at) => (at === index ? { ...item, min: event.target.value } : item)))}
                                                        placeholder="12"
                                                    />
                                                </Field>
                                            </div>
                                            <div className="w-40">
                                                <Field label={index === 0 ? 'Price each' : undefined}>
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        aria-label="Price each"
                                                        value={tier.price}
                                                        onChange={(event) => setTiers(tiers.map((item, at) => (at === index ? { ...item, price: event.target.value } : item)))}
                                                        placeholder="0.00"
                                                    />
                                                </Field>
                                            </div>
                                            <Button aria-label="Remove this quantity price" onClick={() => setTiers(tiers.filter((_, at) => at !== index))}>
                                                <X size={14} />
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {errors.price_tiers && <p className="mt-2 text-[13px] text-ember">{errors.price_tiers}</p>}

                            <Button className="mt-3" onClick={() => setTiers([...tiers, { min: '', price: '' }])}>
                                <Plus size={14} /> Add quantity price
                            </Button>
                        </div>
                    </Card>

                    <Card
                        title="Identifiers"
                        text="Used to find the product at the till and to scan it."
                        action={
                            product && (product.sku || product.barcode) && (
                                <Button className="-mt-1" onClick={() => window.open(`${base}/labels?ids=${product.id}`, '_blank', 'noreferrer')}>
                                    <Printer size={14} /> Print label
                                </Button>
                            )
                        }
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label="SKU"
                                error={errors.sku}
                                hint={form.sku || form.barcode ? undefined : 'No barcode on the product? Give it a SKU, then print a label the scanner can read.'}
                            >
                                <div className="flex gap-2">
                                    <Input value={form.sku} onChange={set('sku')} placeholder="TEE-BLK-M" />
                                    {!form.sku && form.name.trim() && (
                                        <Button onClick={() => setForm({ ...form, sku: makeSku(form.name) })}>Generate</Button>
                                    )}
                                </div>
                            </Field>
                            <Field label="Barcode" error={errors.barcode}>
                                <Input value={form.barcode} onChange={set('barcode')} placeholder="EAN or UPC" inputMode="numeric" />
                            </Field>
                        </div>
                    </Card>

                    <Card title="Inventory">
                        <div className="mt-3 space-y-3">
                            <Checkbox
                                label="Track quantity"
                                hint="Stock goes down with each order and the product stops selling at zero."
                                checked={form.track_stock}
                                onChange={set('track_stock')}
                            />
                            {form.track_stock && !product && (
                                <div className="max-w-xs">
                                    <Field label="In stock">
                                        <Input type="number" min="0" value={form.stock} onChange={set('stock')} />
                                    </Field>
                                </div>
                            )}
                            <Checkbox label="This is a physical product" checked={form.physical} onChange={set('physical')} />
                        </div>
                    </Card>

                    {product && product.track_stock && <StockAdjust product={product} />}

                    {product && data.orders.length > 0 && (
                        <Card title="Recent orders" flush>
                            <ul className="mt-3 p-2">
                                {data.orders.map((order) => (
                                    <li key={order.id}>
                                        <Link to={`/orders/${order.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-wash">
                                            <span className="font-semibold">#{order.id}</span>
                                            <span>{order.customer?.name}</span>
                                            <span className="text-subtle">{date(order.created_at)}</span>
                                            <span className="ml-auto">
                                                <Status value={order.status} />
                                            </span>
                                            <span className="w-24 text-right tabular-nums">{money(order.total)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </div>

                <div>
                    {product && (
                        <Aside title="Sales">
                            <div className="flex items-center justify-between">
                                <Status value={product.status} />
                                <span className="text-subtle">{product.units_sold ?? 0} sold</span>
                            </div>
                        </Aside>
                    )}

                    <Aside title="Categories">
                        <div className="space-y-3">
                            <Input
                                aria-label="Add a category"
                                placeholder="Type and press Enter"
                                value={categoryDraft}
                                list="shop-categories"
                                onChange={(event) => setCategoryDraft(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        addCategory(categoryDraft);
                                    }
                                }}
                            />
                            <datalist id="shop-categories">
                                {suggestions.map((title) => (
                                    <option key={title} value={title} />
                                ))}
                            </datalist>
                            {categories.length > 0 && (
                                <ul className="flex flex-wrap gap-1.5">
                                    {categories.map((title) => (
                                        <li key={title} className="flex items-center gap-1 rounded-lg bg-wash py-1 pl-2.5 pr-1.5 text-[13px] font-medium ring-1 ring-black/5">
                                            {title}
                                            <button
                                                type="button"
                                                aria-label={`Remove ${title}`}
                                                onClick={() => setCategories(categories.filter((item) => item !== title))}
                                                className="rounded p-0.5 hover:bg-black/10"
                                            >
                                                <X size={12} />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </Aside>

                    <Aside title="Storefront">
                        <div>
                            <Checkbox
                                label="Featured product"
                                hint="Marks the product so your storefront can highlight it."
                                checked={form.is_featured}
                                onChange={set('is_featured')}
                            />
                        </div>
                    </Aside>
                </div>
            </div>
        </Page>
    );
}

// a short code from the product's name, with digits on the end so two similar names differ
const makeSku = (name) => {
    const letters = name
        .toUpperCase()
        .replace(/[^A-Z0-9 ]/g, '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .map((word) => word.slice(0, 4))
        .join('-');

    return `${letters}-${String(Math.floor(Math.random() * 900) + 100)}`;
};

function Photo({ src, onRemove }) {
    return (
        <div className="group relative aspect-square overflow-hidden rounded-xl ring-1 ring-black/10">
            <img src={src} alt="" className="size-full object-cover" />
            <button
                type="button"
                aria-label="Remove photo"
                onClick={onRemove}
                className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-md bg-white/90 text-ink opacity-0 shadow group-hover:opacity-100 focus:opacity-100"
            >
                <X size={13} />
            </button>
        </div>
    );
}
