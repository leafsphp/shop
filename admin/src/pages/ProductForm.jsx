import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Printer, X } from 'lucide-react';
import { api, base } from '../api';
import { Link, navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import StockAdjust from './StockAdjust';
import { Aside, Button, Card, Checkbox, Field, Input, Loading, Modal, Page, Status, Textarea } from '../ui';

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
    const { money, notify, refresh, setSaveBar } = useStore();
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
    const [removing, setRemoving] = useState(false);
    const [saved, setSaved] = useState(null);
    const picker = useRef(null);

    const product = id ? data?.product : null;

    useEffect(() => {
        if (!product) {
            return;
        }

        const loaded = {
            name: product.name,
            sku: product.sku ?? '',
            barcode: product.barcode ?? '',
            description: product.description ?? '',
            price: String(product.price),
            track_stock: product.track_stock,
            stock: product.stock,
            physical: product.physical,
            is_featured: product.is_featured,
        };
        const titles = product.categories.map((category) => category.title);

        setForm(loaded);
        setCategories(titles);
        setTiers(product.price_tiers ?? []);
        setKept(product.images ?? []);
        setFiles([]);
        setSaved(JSON.stringify([loaded, titles, product.price_tiers ?? [], product.images ?? [], 0]));
    }, [product]);

    // what is on screen, as text, so a change is easy to spot
    const snapshot = JSON.stringify([form, categories, tiers, kept, files.length]);

    const dirty = Boolean(id) && saved !== null && saved !== snapshot;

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
            const result = await api.post(id ? `/products/${id}` : '/products', body);

            notify(id ? 'Product saved' : 'Product created');
            refresh();

            if (id) {
                setTiers(result.price_tiers ?? []);
                setKept(result.images ?? []);
                setFiles([]);
                setSaved(JSON.stringify([form, categories, result.price_tiers ?? [], result.images ?? [], 0]));
            } else {
                navigate(`/products/${result.id}`);
            }
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const discard = () => {
        const [oldForm, oldCategories, oldTiers, oldKept] = JSON.parse(saved);

        setForm(oldForm);
        setCategories(oldCategories);
        setTiers(oldTiers);
        setKept(oldKept);
        setFiles([]);
        setErrors({});
    };

    // unsaved changes take over the top bar, the way Shopify's admin does it
    useEffect(() => {
        setSaveBar(dirty ? { onSave: save, onDiscard: discard, saving } : null);

        return () => setSaveBar(null);
    }, [dirty, saving, snapshot]);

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
            title={product ? form.name || product.name : 'Add product'}
            badge={product && <Status value={product.status} />}
            actions={
                <>
                    {product?.status === 'archived' && <Button onClick={unarchive}>Unarchive product</Button>}
                    {product?.status === 'active' && (
                        <Button tone="danger" onClick={() => setRemoving(true)}>
                            {product.units_sold > 0 ? 'Archive product' : 'Delete product'}
                        </Button>
                    )}
                    {!id && (
                        <Button tone="primary" onClick={save} disabled={saving}>
                            {saving ? 'Saving' : 'Save'}
                        </Button>
                    )}
                </>
            }
        >
            <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-4 lg:col-span-2">
                    <Card>
                        <div className="space-y-4">
                            <Field label="Title" error={errors.name}>
                                <Input value={form.name} onChange={set('name')} placeholder="Short sleeve t-shirt" />
                            </Field>
                            <Field label="Description">
                                <Textarea rows={5} value={form.description} onChange={set('description')} />
                            </Field>
                        </div>
                    </Card>

                    <Card title="Media">
                        <div className="mt-1 grid grid-cols-3 gap-3 sm:grid-cols-4">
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
                                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#8a8a8a] text-subtle hover:bg-wash"
                            >
                                <ImagePlus size={18} />
                                <span className="text-xs font-medium">Add image</span>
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
                        <div className="mt-1 max-w-xs">
                            <Field label="Price" error={errors.price}>
                                <Input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="0.00" />
                            </Field>
                        </div>

                        <div className="mt-5 border-t pt-4">
                            <p className="font-semibold">Quantity price breaks</p>
                            <p className="text-subtle">For wholesale buyers. Customers who buy this many or more pay the lower price for each one.</p>

                            {tiers.length > 0 && (
                                <ul className="mt-3 space-y-2">
                                    {tiers.map((tier, index) => (
                                        <li key={index} className="flex items-end gap-2">
                                            <div className="w-32">
                                                <Field label={index === 0 ? 'Minimum quantity' : undefined}>
                                                    <Input
                                                        type="number"
                                                        min="2"
                                                        aria-label="Minimum quantity"
                                                        value={tier.min}
                                                        onChange={(event) => setTiers(tiers.map((item, at) => (at === index ? { ...item, min: event.target.value } : item)))}
                                                        placeholder="12"
                                                    />
                                                </Field>
                                            </div>
                                            <div className="w-40">
                                                <Field label={index === 0 ? 'Price per item' : undefined}>
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        aria-label="Price per item"
                                                        value={tier.price}
                                                        onChange={(event) => setTiers(tiers.map((item, at) => (at === index ? { ...item, price: event.target.value } : item)))}
                                                        placeholder="0.00"
                                                    />
                                                </Field>
                                            </div>
                                            <Button aria-label="Remove this price break" onClick={() => setTiers(tiers.filter((_, at) => at !== index))}>
                                                <X size={14} />
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {errors.price_tiers && <p className="mt-2 text-[13px] text-[#8e1f0b]">{errors.price_tiers}</p>}

                            <Button className="mt-3" onClick={() => setTiers([...tiers, { min: '', price: '' }])}>
                                <Plus size={14} /> Add price break
                            </Button>
                        </div>
                    </Card>

                    <Card
                        title="Inventory"
                        action={
                            product && (product.sku || product.barcode) && (
                                <Button className="-mt-1" onClick={() => window.open(`${base}/labels?ids=${product.id}`, '_blank', 'noreferrer')}>
                                    <Printer size={14} /> Print label
                                </Button>
                            )
                        }
                    >
                        <div className="mt-1 space-y-4">
                            <Checkbox
                                label="Track quantity"
                                hint="Stock goes down with each order and the product stops selling at zero."
                                checked={form.track_stock}
                                onChange={set('track_stock')}
                            />
                            {form.track_stock && !product && (
                                <div className="max-w-xs">
                                    <Field label="Quantity">
                                        <Input type="number" min="0" value={form.stock} onChange={set('stock')} />
                                    </Field>
                                </div>
                            )}
                            <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                            <Field
                                label="SKU (Stock Keeping Unit)"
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
                            <Field label="Barcode (ISBN, UPC, GTIN, etc.)" error={errors.barcode}>
                                <Input value={form.barcode} onChange={set('barcode')} inputMode="numeric" />
                            </Field>
                            </div>
                        </div>
                    </Card>

                    <Card title="Shipping">
                        <div className="mt-1">
                            <Checkbox label="This is a physical product" checked={form.physical} onChange={set('physical')} />
                        </div>
                    </Card>

                    {product && product.track_stock && <StockAdjust product={product} />}

                    {product && data.orders.length > 0 && (
                        <Card title="Recent orders" flush>
                            <ul className="mt-2 divide-y border-t">
                                {data.orders.map((order) => (
                                    <li key={order.id}>
                                        <Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-wash">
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

                <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
                    {product && (
                        <Aside title="Status">
                            <div className="flex items-center justify-between">
                                <Status value={product.status} />
                                <span className="text-subtle">{product.units_sold ?? 0} sold</span>
                            </div>
                        </Aside>
                    )}

                    <Aside title="Product organization">
                        <div className="space-y-3">
                            <Input
                                aria-label="Category"
                                placeholder="Add a category, then press Enter"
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

                    <Aside title="Publishing">
                        <div>
                            <Checkbox
                                label="Featured on Online Store"
                                hint="Marks the product so your storefront can highlight it."
                                checked={form.is_featured}
                                onChange={set('is_featured')}
                            />
                        </div>
                    </Aside>
                </div>
            </div>

            {removing && (
                <Modal
                    title={product.units_sold > 0 ? `Archive ${product.name}?` : `Delete ${product.name}?`}
                    onClose={() => setRemoving(false)}
                    footer={
                        <>
                            <Button onClick={() => setRemoving(false)}>Cancel</Button>
                            <Button tone="danger" onClick={remove}>
                                {product.units_sold > 0 ? 'Archive product' : 'Delete product'}
                            </Button>
                        </>
                    }
                >
                    <p>
                        {product.units_sold > 0
                            ? "Archiving hides this product from your sales channels. It stays on past orders, and you can unarchive it at any time."
                            : "This can't be undone."}
                    </p>
                </Modal>
            )}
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
