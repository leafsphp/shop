import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Home, Menu, Package, ScanLine, Search, Settings, ShoppingBag, Users, X } from 'lucide-react';
import { api } from './api';
import { Link, navigate, usePath } from './router';
import { useStore } from './store';
import { Banner, cx, initials } from './ui';

// The navigation follows Shopify's admin: the main sections, each with its
// own sub-pages, then sales channels, with Settings at the bottom.
const links = [
    { to: '/', label: 'Home', icon: Home },
    {
        to: '/orders',
        label: 'Orders',
        icon: ShoppingBag,
        count: 'open_orders',
        needs: ['orders.read'],
        children: [
            { to: '/invoices', label: 'Invoices', needs: ['finance.read'] },
            { to: '/payment-links', label: 'Payment links', needs: ['orders.read'] },
        ],
    },
    {
        to: '/products',
        label: 'Products',
        icon: Package,
        needs: ['products.read'],
        children: [{ to: '/inventory', label: 'Inventory', needs: ['products.read', 'inventory.adjust'] }],
    },
    { to: '/customers', label: 'Customers', icon: Users, needs: ['orders.read'] },
];

const channels = [{ to: '/pos', label: 'Point of sale', icon: ScanLine, needs: ['pos.sell'] }];

/**
 * Search across products, orders and customers. The lists load the first
 * time the box is used and are filtered in the browser after that.
 */
function Finder() {
    const [query, setQuery] = useState('');
    const [index, setIndex] = useState(null);
    const [open, setOpen] = useState(false);
    const input = useRef(null);

    const load = () => {
        if (index) {
            return;
        }

        const list = (path) => api.get(path).catch(() => []);

        Promise.all([list('/products'), list('/orders'), list('/customers')]).then(([products, orders, customers]) =>
            setIndex([
                ...products.map((item) => ({ to: `/products/${item.id}`, label: item.name, extra: `${item.sku ?? ''} ${item.barcode ?? ''}`, kind: 'Product', icon: Package })),
                ...orders.map((item) => ({ to: `/orders/${item.id}`, label: `#${item.id} ${item.customer?.name ?? ''}`, kind: 'Order', icon: ShoppingBag })),
                ...customers.map((item) => ({ to: `/customers/${item.id}`, label: item.name, extra: `${item.email ?? ''} ${item.phone ?? ''}`, kind: 'Customer', icon: Users })),
            ]),
        );
    };

    useEffect(() => {
        const shortcut = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                input.current?.focus();
            }
        };

        window.addEventListener('keydown', shortcut);

        return () => window.removeEventListener('keydown', shortcut);
    }, []);

    const results = useMemo(() => {
        const needle = query.trim().toLowerCase();

        if (!needle || !index) {
            return [];
        }

        return index.filter((item) => `${item.label} ${item.extra ?? ''}`.toLowerCase().includes(needle)).slice(0, 8);
    }, [query, index]);

    const pick = (item) => {
        setQuery('');
        setOpen(false);
        input.current?.blur();
        navigate(item.to);
    };

    return (
        <div className="relative w-full max-w-xl">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/60" />
            <input
                ref={input}
                type="search"
                aria-label="Search the store"
                placeholder="Search"
                value={query}
                onFocus={() => {
                    load();
                    setOpen(true);
                }}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && results[0]) {
                        pick(results[0]);
                    }

                    if (event.key === 'Escape') {
                        input.current?.blur();
                    }
                }}
                className="h-8 w-full rounded-lg bg-[#303030] pl-9 pr-12 text-[13px] text-white outline-none ring-1 ring-white/20 placeholder:text-white/60 hover:ring-white/40 focus:bg-[#1a1a1a] focus:ring-white/60"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-white/10 px-1.5 font-sans text-[11px] text-white/60">⌘ K</kbd>

            {open && query.trim() && (
                <ul className="absolute inset-x-0 top-10 z-50 overflow-hidden rounded-xl bg-white py-1 text-ink shadow-2xl ring-1 ring-black/10">
                    {results.length === 0 && <li className="px-3 py-2 text-subtle">{index ? 'No results found' : 'Searching'}</li>}
                    {results.map((item) => (
                        <li key={item.to}>
                            <button type="button" onMouseDown={() => pick(item)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-wash">
                                <item.icon size={15} className="shrink-0 text-subtle" />
                                <span className="truncate">{item.label}</span>
                                <span className="ml-auto text-xs text-subtle">{item.kind}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export default function Shell({ children }) {
    const path = usePath();
    const { meta, can, saveBar } = useStore();
    const [open, setOpen] = useState(false);

    const at = (to) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));
    const allowed = (link) => !link.needs || can(...link.needs);

    const row = (isActive, child = false) =>
        cx(
            'flex h-7 items-center gap-2 rounded-lg pr-2 text-[13px]',
            child ? 'pl-8' : 'pl-2',
            isActive ? 'bg-white font-semibold text-ink shadow-[0_1px_0_rgb(0_0_0/0.06)]' : 'font-medium text-[#4a4a4a] hover:bg-black/5 hover:text-ink',
        );

    const entry = ({ to, label, icon: Icon, count, children: kids = [] }) => {
        const shownKids = kids.filter(allowed);
        const expanded = at(to) || shownKids.some((kid) => at(kid.to));

        return (
            <li key={to}>
                <Link to={to} onClick={() => setOpen(false)} aria-current={at(to) ? 'page' : undefined} className={row(at(to))}>
                    <Icon size={16} className="shrink-0" />
                    <span className="truncate">{label}</span>
                    {count && meta?.stats?.[count] > 0 && (
                        <span className="ml-auto rounded-md bg-black/[0.08] px-1.5 text-xs font-medium text-ink">{meta.stats[count]}</span>
                    )}
                </Link>
                {expanded && shownKids.length > 0 && (
                    <ul className="mt-0.5 space-y-0.5">
                        {shownKids.map((kid) => (
                            <li key={kid.to}>
                                <Link to={kid.to} onClick={() => setOpen(false)} aria-current={at(kid.to) ? 'page' : undefined} className={row(at(kid.to), true)}>
                                    {kid.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </li>
        );
    };

    const shownChannels = channels.filter(allowed);

    return (
        <div className="min-h-screen pt-14 md:pl-60">
            <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 bg-frame px-3 md:px-4">
                <button
                    type="button"
                    aria-label={open ? 'Close menu' : 'Open menu'}
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 md:hidden"
                >
                    {open ? <X size={18} /> : <Menu size={18} />}
                </button>

                <Link to="/" className="hidden min-w-0 items-center gap-2 md:flex md:w-56">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-flame to-ember text-[11px] font-bold text-white">
                        {initials(meta?.name)}
                    </span>
                    <span className="truncate text-sm font-semibold text-white">{meta?.name}</span>
                </Link>

                {saveBar ? (
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-3" role="region" aria-label="Unsaved changes">
                        <p className="truncate text-sm font-semibold text-white">Unsaved changes</p>
                        <div className="flex shrink-0 gap-2">
                            <button
                                type="button"
                                onClick={saveBar.onDiscard}
                                disabled={saveBar.saving}
                                className="h-7 rounded-lg bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
                            >
                                Discard
                            </button>
                            <button
                                type="button"
                                onClick={saveBar.onSave}
                                disabled={saveBar.saving}
                                className="h-7 rounded-lg bg-white px-3 text-xs font-semibold text-ink hover:bg-neutral-200 disabled:opacity-60"
                            >
                                {saveBar.saving ? 'Saving' : 'Save'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="flex min-w-0 flex-1 justify-center">
                            <Finder />
                        </div>
                        <a
                            href="/"
                            className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white md:flex md:w-56 md:justify-end"
                        >
                            View store <ExternalLink size={14} />
                        </a>
                    </>
                )}
            </header>

            <nav
                aria-label="Admin"
                className={cx(
                    'fixed bottom-0 left-0 top-14 z-30 w-full flex-col overflow-y-auto bg-nav p-3 md:flex md:w-60',
                    open ? 'flex' : 'hidden',
                )}
            >
                <ul className="space-y-0.5">{links.filter(allowed).map(entry)}</ul>

                {shownChannels.length > 0 && (
                    <>
                        <p className="mb-1 mt-5 px-2 text-xs font-medium text-subtle">Sales channels</p>
                        <ul className="space-y-0.5">{shownChannels.map(entry)}</ul>
                    </>
                )}

                <ul className="mt-auto space-y-0.5 pt-5">
                    {can('products.read', 'inventory.adjust', 'staff.manage', 'settings') && entry({ to: '/settings', label: 'Settings', icon: Settings })}
                </ul>
                <p className="px-2 pt-2 text-[11px] text-subtle">
                    {meta?.role ? `${meta.role} · ` : ''}Shoply {meta?.version}
                </p>
            </nav>

            <main className="min-h-[calc(100vh-3.5rem)]">
                {meta?.unguarded && (
                    <div className="mx-auto max-w-[80rem] px-4 pt-5 sm:px-6">
                        <Banner title="This admin is open to anyone">
                            <p>
                                No guard is set and debug mode is on, so anyone who can reach this app can open the admin. Add a{' '}
                                <code className="font-mono">guard</code> to <code className="font-mono">config/shop.php</code> before you go live.
                            </p>
                        </Banner>
                    </div>
                )}
                {children}
            </main>
        </div>
    );
}
