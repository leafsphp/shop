import { useEffect, useRef, useState } from 'react';
import { Camera, Minus, Plus, ScanLine, X } from 'lucide-react';
import { api } from '../api';
import { navigate } from '../router';
import { useStore } from '../store';
import { Button, Card, Input, Page } from '../ui';

const methods = [
    { key: 'cash', label: 'Cash' },
    { key: 'terminal', label: 'Card terminal' },
    { key: 'transfer', label: 'Transfer' },
];

export default function Pos() {
    const { money, notify } = useStore();
    const [code, setCode] = useState('');
    const [cart, setCart] = useState([]);
    const [busy, setBusy] = useState(false);
    const [camera, setCamera] = useState(false);
    const [last, setLast] = useState(null);
    const input = useRef(null);
    const video = useRef(null);

    const total = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
    const cameraSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;

    useEffect(() => input.current?.focus(), []);

    const add = (product) => {
        setCart((lines) => {
            const found = lines.find((line) => line.product.id === product.id);

            return found
                ? lines.map((line) => (line === found ? { ...line, quantity: line.quantity + 1 } : line))
                : [...lines, { product, quantity: 1 }];
        });
    };

    const lookup = async (value) => {
        const wanted = value.trim();

        if (!wanted) {
            return;
        }

        try {
            add(await api.get(`/pos/lookup?code=${encodeURIComponent(wanted)}`));
            setLast(null);
        } catch (error) {
            notify(error.message, 'error');
        }

        setCode('');
        input.current?.focus();
    };

    const change = (id, by) =>
        setCart((lines) =>
            lines
                .map((line) => (line.product.id === id ? { ...line, quantity: line.quantity + by } : line))
                .filter((line) => line.quantity > 0),
        );

    const charge = async (method) => {
        setBusy(true);

        try {
            const order = await api.post('/pos/sale', {
                items: cart.map((line) => ({ product_id: line.product.id, quantity: line.quantity })),
            });

            await api.post(`/orders/${order.id}/paid`, { method });
            setLast({ id: order.id, total, method });
            setCart([]);
            notify(`Sale #${order.id} recorded`);
        } catch (error) {
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        } finally {
            setBusy(false);
            input.current?.focus();
        }
    };

    // camera scanning, where the browser has a barcode detector
    useEffect(() => {
        if (!camera) {
            return undefined;
        }

        let stream;
        let stopped = false;
        let recent = '';

        (async () => {
            try {
                const detector = new window.BarcodeDetector();

                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                video.current.srcObject = stream;
                await video.current.play();

                const tick = async () => {
                    if (stopped) {
                        return;
                    }

                    const found = await detector.detect(video.current).catch(() => []);
                    const value = found[0]?.rawValue;

                    if (value && value !== recent) {
                        recent = value;
                        await lookup(value);
                        setTimeout(() => (recent = ''), 1500);
                    }

                    setTimeout(tick, 250);
                };

                tick();
            } catch {
                notify('Could not open the camera', 'error');
                setCamera(false);
            }
        })();

        return () => {
            stopped = true;
            stream?.getTracks().forEach((track) => track.stop());
        };
    }, [camera]);

    return (
        <Page
            title="Point of sale"
            text="Scan a barcode or type a SKU, then take payment at the counter."
            actions={
                cameraSupported && (
                    <Button onClick={() => setCamera(!camera)}>
                        <Camera size={14} /> {camera ? 'Stop camera' : 'Scan with camera'}
                    </Button>
                )
            }
        >
            <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
                <div>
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
                                placeholder="Scan a barcode or type a SKU, then Enter"
                                aria-label="Barcode or SKU"
                                autoComplete="off"
                            />
                            <Button tone="primary" type="submit">
                                Add
                            </Button>
                        </form>
                        {camera && (
                            <video ref={video} className="mt-4 aspect-video w-full rounded-xl bg-black object-cover" muted playsInline />
                        )}
                    </Card>

                    <Card className="mt-4" flush>
                        {cart.length === 0 ? (
                            <p className="px-6 py-12 text-center text-subtle">
                                {last
                                    ? `Sale #${last.id} paid by ${last.method}, ${money(last.total)}. Scan the next item.`
                                    : 'Nothing scanned yet.'}
                            </p>
                        ) : (
                            <ul className="divide-y divide-line">
                                {cart.map(({ product, quantity }) => (
                                    <li key={product.id} className="flex items-center gap-3 px-5 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold">{product.name}</p>
                                            <p className="text-[13px] text-subtle">
                                                {money(product.price)}
                                                {product.sku ? ` · ${product.sku}` : ''}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Button onClick={() => change(product.id, -1)} aria-label={`One fewer ${product.name}`}>
                                                <Minus size={14} />
                                            </Button>
                                            <span className="w-8 text-center tabular-nums">{quantity}</span>
                                            <Button onClick={() => change(product.id, 1)} aria-label={`One more ${product.name}`}>
                                                <Plus size={14} />
                                            </Button>
                                        </div>
                                        <span className="w-24 text-right tabular-nums">{money(product.price * quantity)}</span>
                                        <Button onClick={() => change(product.id, -quantity)} aria-label={`Remove ${product.name}`}>
                                            <X size={14} />
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>

                <aside>
                    <Card title="Total">
                        <p className="text-3xl font-semibold tabular-nums">{money(total)}</p>
                        <p className="mb-4 mt-1 text-[13px] text-subtle">
                            The sale is only recorded as paid once you pick how the money came in.
                        </p>
                        <div className="grid gap-2">
                            {methods.map((method) => (
                                <Button
                                    key={method.key}
                                    tone={method.key === 'cash' ? 'primary' : 'secondary'}
                                    disabled={busy || cart.length === 0}
                                    onClick={() => charge(method.key)}
                                >
                                    Paid by {method.label.toLowerCase()}
                                </Button>
                            ))}
                        </div>
                        {last && (
                            <Button className="mt-3 w-full" onClick={() => navigate(`/orders/${last.id}`)}>
                                View sale #{last.id}
                            </Button>
                        )}
                    </Card>
                </aside>
            </div>
        </Page>
    );
}
