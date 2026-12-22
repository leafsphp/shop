import { useEffect, useRef, useState } from 'react';
import { Plus, Printer, X } from 'lucide-react';
import { api, base } from '../api';
import { Link, navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import StockAdjust from './StockAdjust';
import { Aside, Button, Card, Field, Input, Loading, Modal, Page, Status, Toggle } from '../ui';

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
    const { meta, money, notify, refresh, setSaveBar } = useStore();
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
    const [shown, setShown] = useState({});
    // the stock numbers after an adjustment on this page, so they show at once.
    // kept apart from the loaded product, so a change here never resets the form
    const [levels, setLevels] = useState(null);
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

        setLevels(null);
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
            <Page title="Product" back="/products">
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    if (id && !product) {
        return (
            <Page title="Product not found" back="/products">
                <Card>This product no longer exists.</Card>
            </Page>
        );
    }

    const suggestions = (allCategories ?? [])
        .map((category) => category.title)
        .filter((title) => !categories.includes(title));

    return (
        <Page
            back="/products"
            title={product ? form.name || product.name : 'Add product'}
            badge={product?.status === 'archived' && <Status value={product.status} />}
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
            <div className="grid grid-cols-1 gap-x-14 gap-y-8 pt-2 lg:grid-cols-3">
                <div className="min-w-0 space-y-6 lg:col-span-2">
                    <div className="flex flex-wrap gap-3">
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
                            aria-label="Add image"
                            title="Add image"
                            onClick={() => picker.current.click()}
                            className="flex size-28 items-center justify-center rounded-[20px] bg-wash text-subtle transition hover:bg-[#ededed] hover:text-ink"
                        >
                            <Plus size={18} />
                        </button>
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
                    </div>

                    <label className="block">
                        <span className="block text-subtle">Product title</span>
                        <input
                            value={form.name}
                            onChange={set('name')}
                            placeholder="Short sleeve t-shirt"
                            className="mt-1 w-full bg-transparent text-[1.75rem] font-semibold leading-tight tracking-tight outline-none placeholder:text-neutral-300"
                        />
                        {errors.name && <span className="mt-1 block text-[13px] text-[#8e1f0b]">{errors.name}</span>}
                    </label>

                    <section className="rounded-3xl bg-white shadow-card focus-within:shadow-[0_0_0_2px_var(--color-ink)]">
                        <textarea
                            rows={6}
                            aria-label="Description"
                            placeholder="Describe this product"
                            value={form.description}
                            onChange={set('description')}
                            className="block w-full resize-y rounded-3xl bg-transparent px-6 py-5 text-[15px] leading-relaxed outline-none placeholder:text-neutral-400"
                        />
                    </section>

                    <section className="divide-y rounded-3xl bg-white shadow-card">
                        <div className="p-6">
                            <label className="block">
                                <span className="block text-[15px] font-semibold">Price</span>
                                <span className="relative mt-3 block max-w-sm">
                                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle">{meta?.currency}</span>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={form.price}
                                        onChange={set('price')}
                                        placeholder="0.00"
                                        className="h-10 rounded-xl pl-14 text-[15px] tabular-nums"
                                    />
                                </span>
                                {errors.price && <span className="mt-1 block text-[13px] text-[#8e1f0b]">{errors.price}</span>}
                            </label>

                            {tiers.length > 0 && (
                                <div className="mt-5">
                                    <p className="font-medium">Quantity price breaks</p>
                                    <p className="text-[13px] text-subtle">For wholesale buyers. Customers who buy this many or more pay the lower price for each one.</p>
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
                                                <button
                                                    type="button"
                                                    aria-label="Remove this price break"
                                                    onClick={() => setTiers(tiers.filter((_, at) => at !== index))}
                                                    className="flex size-9 items-center justify-center rounded-full text-subtle hover:bg-wash hover:text-ink"
                                                >
                                                    <X size={15} />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {errors.price_tiers && <p className="mt-2 text-[13px] text-[#8e1f0b]">{errors.price_tiers}</p>}

                            <div className="mt-4 flex flex-wrap gap-2">
                                <Chip onClick={() => setTiers([...tiers, { min: '', price: '' }])}>Quantity price break</Chip>
                            </div>
                        </div>

                        <div className="p-6">
                            <Toggle
                                strong
                                label="Inventory"
                                hint="Track quantity: stock goes down with each order and the product stops selling at zero."
                                checked={form.track_stock}
                                onChange={set('track_stock')}
                            />

                            {form.track_stock && !product && (
                                <div className="mt-4 max-w-sm">
                                    <Field label="Quantity">
                                        <Input type="number" min="0" value={form.stock} onChange={set('stock')} className="h-10 rounded-xl" />
                                    </Field>
                                </div>
                            )}

                            {(form.sku || shown.sku || form.barcode || shown.barcode) && (
                                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                    {(form.sku || shown.sku) && (
                                        <Field label="SKU (Stock Keeping Unit)" error={errors.sku}>
                                            <div className="flex gap-2">
                                                <Input value={form.sku} onChange={set('sku')} placeholder="TEE-BLK-M" />
                                                {!form.sku && form.name.trim() && (
                                                    <Button className="h-9" onClick={() => setForm({ ...form, sku: makeSku(form.name) })}>
                                                        Generate
                                                    </Button>
                                                )}
                                            </div>
                                        </Field>
                                    )}
                                    {(form.barcode || shown.barcode) && (
                                        <Field label="Barcode (ISBN, UPC, GTIN, etc.)" error={errors.barcode}>
                                            <Input value={form.barcode} onChange={set('barcode')} inputMode="numeric" />
                                        </Field>
                                    )}
                                </div>
                            )}

                            <div className="mt-4 flex flex-wrap gap-2">
                                {!form.sku && !shown.sku && <Chip onClick={() => setShown({ ...shown, sku: true })}>SKU</Chip>}
                                {!form.barcode && !shown.barcode && <Chip onClick={() => setShown({ ...shown, barcode: true })}>Barcode</Chip>}
                                {product && (product.sku || product.barcode) && (
                                    <button
                                        type="button"
                                        onClick={() => window.open(`${base}/labels?ids=${product.id}`, '_blank', 'noreferrer')}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-wash px-3.5 text-[13px] font-medium hover:bg-[#ededed]"
                                    >
                                        <Printer size={14} /> Print label
                                    </button>
                                )}
                            </div>
                            {!form.sku && !form.barcode && (
                                <p className="mt-3 text-[13px] text-subtle">No barcode on the product? Give it a SKU, then print a label the scanner can read.</p>
                            )}
                        </div>

                        <div className="p-6">
                            <Toggle strong label="Shipping" hint="This is a physical product." checked={form.physical} onChange={set('physical')} />
                        </div>
                    </section>

                    {product && product.track_stock && <StockAdjust product={{ ...product, ...levels }} onChange={(updated) => setLevels({ stock: updated.stock, committed: updated.committed })} />}

                    {product && data.orders.length > 0 && (
                        <Card title="Recent orders" flush className="rounded-3xl">
                            <ul className="mt-3 divide-y border-t">
                                {data.orders.map((order) => (
                                    <li key={order.id}>
                                        <Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-6 py-3 hover:bg-wash">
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

                <div className="text-[15px] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
                    <Aside>
                        <div className="space-y-4">
                            {product && (
                                <p className="flex items-center gap-2.5">
                                    <span
                                        aria-hidden="true"
                                        className={`size-2.5 rounded-full ${product.status === 'active' ? 'bg-[#4cc417]' : 'bg-neutral-400'}`}
                                    />
                                    {product.status === 'active' ? 'Active' : 'Archived'}
                                </p>
                            )}
                            <Toggle
                                label="Featured on Online Store"
                                hint="Marks the product so your storefront can highlight it."
                                checked={form.is_featured}
                                onChange={set('is_featured')}
                            />
                        </div>
                    </Aside>

                    <Aside title="Categories">
                        <div className="space-y-3">
                            {categories.length > 0 && (
                                <ul className="flex flex-wrap gap-1.5">
                                    {categories.map((title) => (
                                        <li key={title} className="flex items-center gap-1 rounded-lg bg-[#ededed] py-1 pl-2.5 pr-1.5 text-sm font-medium">
                                            {title}
                                            <button
                                                type="button"
                                                aria-label={`Remove ${title}`}
                                                onClick={() => setCategories(categories.filter((item) => item !== title))}
                                                className="rounded p-0.5 text-subtle hover:bg-black/10 hover:text-ink"
                                            >
                                                <X size={12} />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <input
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
                                className="h-9 w-full rounded-xl bg-wash px-3 text-sm outline-none placeholder:text-subtle focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--color-ink)]"
                            />
                            <datalist id="shop-categories">
                                {suggestions.map((title) => (
                                    <option key={title} value={title} />
                                ))}
                            </datalist>
                        </div>
                    </Aside>

                    {product && (
                        <Aside>
                            <p className="mb-3 text-subtle">Sales, all time</p>
                            <dl className="space-y-2.5">
                                <div className="flex justify-between gap-3">
                                    <dt>
                                        {product.units_sold ?? 0} {product.units_sold === 1 ? 'unit' : 'units'} sold
                                    </dt>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <dt>{product.track_stock ? `${levels?.stock ?? product.stock} in stock` : 'Inventory not tracked'}</dt>
                                </div>
                                {product.price_tiers?.length > 0 && (
                                    <div className="flex justify-between gap-3">
                                        <dt>
                                            {product.price_tiers.length} quantity price {product.price_tiers.length === 1 ? 'break' : 'breaks'}
                                        </dt>
                                    </div>
                                )}
                            </dl>
                        </Aside>
                    )}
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

/** A dashed pill that adds an optional field, as in "+ SKU" */
function Chip({ onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-[#c4c4c4] px-3 text-[13px] font-medium text-subtle hover:border-solid hover:bg-wash hover:text-ink"
        >
            <Plus size={14} /> {children}
        </button>
    );
}

function Photo({ src, onRemove }) {
    return (
        <div className="group relative size-28 overflow-hidden rounded-[20px] bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_4px_14px_rgb(0_0_0/0.08)]">
            <img src={src} alt="" className="size-full object-cover" />
            <button
                type="button"
                aria-label="Remove photo"
                onClick={onRemove}
                className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-white/95 text-ink opacity-0 shadow group-hover:opacity-100 focus:opacity-100"
            >
                <X size={13} />
            </button>
        </div>
    );
}
