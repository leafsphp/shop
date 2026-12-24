import { useEffect, useRef, useState } from 'react';
import { Camera, Minus, Plus, Printer, ScanLine, UserPlus, X } from 'lucide-react';
import { api } from '../api';
import { navigate } from '../router';
import { useStore } from '../store';
import { priceFor, nextTier } from '../pricing';
import { Button, Card, Field, Input, Page } from '../ui';

const methods = [
    { key: 'cash', label: 'Cash' },
    { key: 'terminal', label: 'Card terminal' },
    { key: 'transfer', label: 'Transfer' },
];

const noCustomer = { name: '', phone: '', email: '' };

export default function Pos() {
    const { money, notify } = useStore();
    const [code, setCode] = useState('');
    const [matches, setMatches] = useState([]);
    const [cart, setCart] = useState([]);
    const [customer, setCustomer] = useState(null);
    const [given, setGiven] = useState('');
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [camera, setCamera] = useState(false);
    const [last, setLast] = useState(null);
    const input = useRef(null);
    const video = useRef(null);

    const total = cart.reduce((sum, line) => sum + priceFor(line.product, line.quantity) * line.quantity, 0);
    const cash = given === '' ? null : Number(given);
    const short = cash !== null && cash < total;
    // any browser that can open a camera. A camera needs a secure page (https, or localhost)
    const cameraSupported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

    useEffect(() => input.current?.focus(), []);

    // typing a name lists the products that match, for goods with no code on them
    useEffect(() => {
        const term = code.trim();

        if (term.length < 2) {
            setMatches([]);

            return undefined;
        }

        const timer = setTimeout(() => {
            api.get(`/pos/search?q=${encodeURIComponent(term)}`)
                .then(setMatches)
                .catch(() => setMatches([]));
        }, 200);

        return () => clearTimeout(timer);
    }, [code]);

    const add = (product) => {
        setCart((lines) => {
            const found = lines.find((line) => line.product.id === product.id);

            return found
                ? lines.map((line) => (line === found ? { ...line, quantity: line.quantity + 1 } : line))
                : [...lines, { product, quantity: 1 }];
        });
        setLast(null);
        setCode('');
        setMatches([]);
        input.current?.focus();
    };

    // a scan or a typed code is looked up exactly; a name falls back to the list
    const lookup = async (value) => {
        const wanted = value.trim();

        if (!wanted) {
            return;
        }

        try {
            add(await api.get(`/pos/lookup?code=${encodeURIComponent(wanted)}`));
        } catch (error) {
            const found = await api.get(`/pos/search?q=${encodeURIComponent(wanted)}`).catch(() => []);

            if (found.length === 1) {
                add(found[0]);
            } else {
                setMatches(found);
                notify(found.length ? 'Pick the product from the list' : error.message, found.length ? 'default' : 'error');
                input.current?.focus();
            }
        }
    };

    const change = (id, by) =>
        setCart((lines) =>
            lines
                .map((line) => (line.product.id === id ? { ...line, quantity: line.quantity + by } : line))
                .filter((line) => line.quantity > 0),
        );

    const charge = async (method) => {
        setBusy(true);
        setErrors({});

        try {
            const order = await api.post('/pos/sale', {
                items: cart.map((line) => ({ product_id: line.product.id, quantity: line.quantity })),
                customer: customer ?? undefined,
            });

            const tendered = method === 'cash' && cash !== null ? cash : undefined;
            const paid = await api.post(`/orders/${order.id}/paid`, { method, tendered });

            setLast({
                id: order.id,
                total: paid.total,
                method,
                change: tendered === undefined ? null : tendered - paid.total,
                receipt: paid.receipt_url,
            });
            setCart([]);
            setCustomer(null);
            setGiven('');
            notify(`Sale #${order.id} recorded`);
        } catch (error) {
            setErrors(error.errors ?? {});
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        } finally {
            setBusy(false);
            input.current?.focus();
        }
    };

    // camera scanning. Browsers with a barcode detector built in use it; the
    // rest, Safari on an iPhone among them, load Shoply's own reader
    useEffect(() => {
        if (!camera) {
            return undefined;
        }

        let stream;
        let stopped = false;
        let recent = '';
        let misses = 0;

        const reader = async () => {
            if ('BarcodeDetector' in window) {
                try {
                    const detector = new window.BarcodeDetector();

                    return async (frame) => (await detector.detect(frame).catch(() => []))[0]?.rawValue ?? null;
                } catch {
                    // a detector that cannot start: fall through to our own
                }
            }

            const { createReader } = await import('../scanner.js');
            const own = createReader();

            return async (frame) => own.read(frame);
        };

        (async () => {
            try {
                const read = await reader();

                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });

                if (stopped) {
                    stream.getTracks().forEach((track) => track.stop());

                    return;
                }

                video.current.srcObject = stream;
                await video.current.play();

                const tick = async () => {
                    if (stopped) {
                        return;
                    }

                    const value = await read(video.current);

                    // a label held in front of the camera is one scan. It counts
                    // again only after it has left the picture for a moment
                    if (!value) {
                        misses++;

                        if (misses >= 5) {
                            recent = '';
                        }
                    } else {
                        misses = 0;

                        if (value !== recent) {
                            recent = value;
                            await lookup(value);
                        }
                    }

                    setTimeout(tick, 200);
                };

                tick();
            } catch (error) {
                notify(error?.name === 'NotAllowedError' ? 'Allow camera access for this site, then try again' : 'Could not open the camera', 'error');
                setCamera(false);
            }
        })();

        return () => {
            stopped = true;
            stream?.getTracks().forEach((track) => track.stop());
        };
    }, [camera]);

    const setField = (key) => (event) => setCustomer({ ...customer, [key]: event.target.value });

    return (
        <Page
            title="Point of sale"
            text="Scan a barcode, type a SKU or search by name, then take payment at the counter."
            actions={
                cameraSupported && (
                    <Button onClick={() => setCamera(!camera)}>
                        <Camera size={14} /> {camera ? 'Stop camera' : 'Scan with camera'}
                    </Button>
                )
            }
        >
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="min-w-0">
                    <Card>
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                lookup(code);
                            }}
                            className="flex items-center gap-2"
                        >
                            <ScanLine size={18} className="shrink-0 text-subtle" aria-hidden="true" />
                            <Input
                                ref={input}
                                value={code}
                                onChange={(event) => setCode(event.target.value)}
                                placeholder="Scan a barcode, or type a SKU or a product name"
                                aria-label="Barcode, SKU or product name"
                                autoComplete="off"
                            />
                            <Button tone="primary" type="submit">
                                Add
                            </Button>
                        </form>

                        {matches.length > 0 && (
                            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl ring-1 ring-black/10" aria-label="Matching products">
                                {matches.map((product) => {
                                    const out = product.track_stock && product.stock < 1;

                                    return (
                                        <li key={product.id}>
                                            <button
                                                type="button"
                                                disabled={out}
                                                onClick={() => add(product)}
                                                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-wash disabled:opacity-50"
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate font-semibold">{product.name}</span>
                                                    <span className="block text-[13px] text-subtle">
                                                        {[product.sku, out ? 'Out of stock' : product.track_stock && `${product.stock} in stock`]
                                                            .filter(Boolean)
                                                            .join(' · ') || 'No code'}
                                                    </span>
                                                </span>
                                                <span className="tabular-nums">{money(product.price)}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}

                        {camera && (
                            <>
                                <video ref={video} className="mt-4 aspect-video w-full rounded-xl bg-black object-cover" muted playsInline autoPlay />
                                <p className="mt-2 text-[13px] text-subtle">Hold the barcode flat and fill most of the picture with it.</p>
                            </>
                        )}
                    </Card>

                    <Card className="mt-4" flush>
                        {cart.length === 0 ? (
                            <div className="px-6 py-12 text-center text-subtle">
                                {last ? (
                                    <>
                                        <p className="text-base font-semibold text-ink">
                                            Sale #{last.id} paid, {money(last.total)}
                                        </p>
                                        {last.change !== null && <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">Change {money(last.change)}</p>}
                                        <div className="mt-4 flex justify-center gap-2">
                                            {last.receipt && (
                                                <Button tone="primary" onClick={() => window.open(`${last.receipt}?print=1`, '_blank', 'noreferrer')}>
                                                    <Printer size={14} /> Print receipt
                                                </Button>
                                            )}
                                            <Button onClick={() => navigate(`/orders/${last.id}`)}>View sale</Button>
                                        </div>
                                        <p className="mt-4">Scan the next item to start a new sale.</p>
                                    </>
                                ) : (
                                    'Nothing scanned yet.'
                                )}
                            </div>
                        ) : (
                            <ul className="divide-y divide-line">
                                {cart.map(({ product, quantity }) => {
                                    const each = priceFor(product, quantity);
                                    const next = nextTier(product, quantity);

                                    return (
                                        <li key={product.id} className="px-5 py-3">
                                            <div className="flex items-baseline justify-between gap-3">
                                                <p className="min-w-0 truncate font-semibold">{product.name}</p>
                                                <span className="shrink-0 tabular-nums">{money(each * quantity)}</span>
                                            </div>
                                            <div className="mt-1 flex items-center justify-between gap-3">
                                                <div className="min-w-0 text-[13px] text-subtle">
                                                    <p>
                                                        {money(each)} each
                                                        {each < product.price ? ' (quantity price)' : ''}
                                                        {product.sku ? ` · ${product.sku}` : ''}
                                                    </p>
                                                    {next && (
                                                        <p>
                                                            {next.min} or more: {money(next.price)} each
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1">
                                                    <Button onClick={() => change(product.id, -1)} aria-label={`One fewer ${product.name}`}>
                                                        <Minus size={14} />
                                                    </Button>
                                                    <span className="w-8 text-center tabular-nums">{quantity}</span>
                                                    <Button onClick={() => change(product.id, 1)} aria-label={`One more ${product.name}`}>
                                                        <Plus size={14} />
                                                    </Button>
                                                    <Button onClick={() => change(product.id, -quantity)} aria-label={`Remove ${product.name}`}>
                                                        <X size={14} />
                                                    </Button>
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Card>
                </div>

                <aside className="space-y-4">
                    <Card title="Total">
                        <p className="text-3xl font-semibold tabular-nums">{money(total)}</p>

                        <div className="mt-4">
                            <Field label="Cash given" hint={cash !== null && !short ? `Change ${money(cash - total)}` : 'Optional. Shows the change to hand back.'} error={short ? 'Less than the total' : errors.tendered}>
                                <Input type="number" min="0" step="0.01" inputMode="decimal" value={given} onChange={(event) => setGiven(event.target.value)} placeholder="0.00" />
                            </Field>
                        </div>

                        <div className="mt-4 grid gap-2">
                            {methods.map((method) => (
                                <Button
                                    key={method.key}
                                    tone={method.key === 'cash' ? 'primary' : 'secondary'}
                                    disabled={busy || cart.length === 0 || (method.key === 'cash' && short)}
                                    onClick={() => charge(method.key)}
                                >
                                    Paid by {method.label.toLowerCase()}
                                </Button>
                            ))}
                        </div>
                        <p className="mt-3 text-[13px] text-subtle">The sale is only recorded as paid once you pick how the money came in.</p>
                    </Card>

                    <Card
                        title="Customer"
                        action={
                            customer ? (
                                <Button onClick={() => setCustomer(null)} className="-mt-1">
                                    Remove
                                </Button>
                            ) : (
                                <Button onClick={() => setCustomer(noCustomer)} className="-mt-1">
                                    <UserPlus size={14} /> Add
                                </Button>
                            )
                        }
                    >
                        {customer ? (
                            <div className="mt-3 space-y-3">
                                <Field label="Name" error={errors.customer}>
                                    <Input value={customer.name} onChange={setField('name')} />
                                </Field>
                                <Field label="Phone" error={errors.contact}>
                                    <Input type="tel" value={customer.phone} onChange={setField('phone')} />
                                </Field>
                                <Field label="Email">
                                    <Input type="email" value={customer.email} onChange={setField('email')} />
                                </Field>
                            </div>
                        ) : (
                            <p className="text-subtle">Walk-in customer. Add a name and number to keep this sale on their record.</p>
                        )}
                    </Card>
                </aside>
            </div>
        </Page>
    );
}
