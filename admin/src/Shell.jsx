import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, FileText, Home, Link2, Menu, ScanLine, Package, PanelLeft, Search, Settings, ShoppingBag, Users, X } from 'lucide-react';
import { api } from './api';
import { Link, navigate, usePath } from './router';
import { useStore } from './store';
import { cx, initials } from './ui';

const links = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/orders', label: 'Orders', icon: ShoppingBag, count: 'open_orders', needs: ['orders.read'] },
    { to: '/products', label: 'Products', icon: Package, needs: ['products.read'] },
    { to: '/customers', label: 'Customers', icon: Users, needs: ['orders.read'] },
    { to: '/pos', label: 'Point of sale', icon: ScanLine, needs: ['pos.sell'] },
    { to: '/invoices', label: 'Invoices', icon: FileText, needs: ['finance.read'] },
    { to: '/payment-links', label: 'Payment links', icon: Link2, needs: ['orders.read'] },
    { to: '/settings', label: 'Settings', icon: Settings, needs: ['products.read', 'inventory.adjust', 'staff.manage', 'settings'] },
];

/**
 * Search across products, orders and customers. The lists load the first
 * time the box is used and are filtered in the browser after that.
 */
function Finder({ onPick }) {
    const [query, setQuery] = useState('');
    const [index, setIndex] = useState(null);
    const [open, setOpen] = useState(false);
    const input = useRef(null);

    const load = () => {
        if (index) {
            return;
        }

        Promise.all([api.get('/products'), api.get('/orders'), api.get('/customers')]).then(
            ([products, orders, customers]) =>
                setIndex([
                    ...products.map((item) => ({ to: `/products/${item.id}`, label: item.name, kind: 'Product', icon: Package })),
                    ...orders.map((item) => ({
                        to: `/orders/${item.id}`,
                        label: `#${item.id} ${item.customer?.name ?? ''}`,
                        kind: 'Order',
                        icon: ShoppingBag,
                    })),
                    ...customers.map((item) => ({
                        to: `/customers/${item.id}`,
                        label: item.name,
                        extra: `${item.email ?? ''} ${item.phone ?? ''}`,
                        kind: 'Customer',
                        icon: Users,
                    })),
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
        onPick?.();
    };

    return (
        <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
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
                className="h-9 w-full rounded-xl bg-white/10 pl-9 pr-10 text-sm text-white outline-none ring-1 ring-white/10 placeholder:text-white/50 focus:ring-white/40"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-sans text-xs text-white/40">⌘K</kbd>

            {open && query.trim() && (
                <ul className="absolute inset-x-0 top-11 z-40 overflow-hidden rounded-xl bg-white py-1 text-ink shadow-2xl">
                    {results.length === 0 && <li className="px-3 py-2 text-subtle">{index ? 'Nothing found' : 'Searching'}</li>}
                    {results.map((item) => (
                        <li key={item.to}>
                            <button
                                type="button"
                                onMouseDown={() => pick(item)}
                                className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-wash"
                            >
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
    const { meta, can } = useStore();
    const [open, setOpen] = useState(false);
    const [mini, setMini] = useState(() => localStorage.getItem('shop.sidebar') === 'mini');

    const active = (to) => (to === '/' ? path === '/' : path.startsWith(to));

    const resize = (next) => {
        setMini(next);
        localStorage.setItem('shop.sidebar', next ? 'mini' : 'full');
    };

    // searching from the narrow sidebar opens it first, then puts the cursor in the box
    const search = () => {
        resize(false);
        setTimeout(() => document.querySelector('nav[aria-label="Admin"] input[type="search"]')?.focus(), 50);
    };

    useEffect(() => {
        const shortcut = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && mini) {
                event.preventDefault();
                search();
            }
        };

        window.addEventListener('keydown', shortcut);

        return () => window.removeEventListener('keydown', shortcut);
    }, [mini]);

    const tile = (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-flame to-ember text-xs font-bold text-white">
            {initials(meta?.name)}
        </span>
    );

    const brand = (
        <span className="flex min-w-0 items-center gap-2.5">
            {tile}
            <span className="truncate text-sm font-semibold text-white">{meta?.name}</span>
        </span>
    );

    const toggle = (
        <button
            type="button"
            aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!mini}
            title={mini ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => resize(!mini)}
            className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white md:flex"
        >
            <PanelLeft size={17} />
        </button>
    );

    const item = (isActive) =>
        cx(
            'flex h-9 items-center gap-3 rounded-xl text-sm font-medium',
            mini ? 'md:w-9 md:justify-center md:px-0 px-3' : 'px-3',
            isActive ? 'bg-rail text-white ring-1 ring-white/10' : 'text-white/70 hover:bg-white/5 hover:text-white',
        );

    const label = mini ? 'md:hidden' : '';

    return (
        <div className={cx('min-h-screen transition-[padding] duration-200', mini ? 'md:pl-[68px]' : 'md:pl-64')}>
            <header className="flex h-14 items-center justify-between px-4 md:hidden">
                {brand}
                <button
                    type="button"
                    aria-label={open ? 'Close menu' : 'Open menu'}
                    onClick={() => setOpen(!open)}
                    className="flex size-9 items-center justify-center rounded-lg text-white hover:bg-white/10"
                >
                    {open ? <X size={19} /> : <Menu size={19} />}
                </button>
            </header>

            <nav
                aria-label="Admin"
                className={cx(
                    'fixed inset-y-0 left-0 z-30 w-full flex-col gap-4 bg-frame p-4 transition-[width] duration-200 md:flex',
                    mini ? 'md:w-[68px] md:items-center' : 'md:w-64',
                    open ? 'top-14 flex' : 'hidden',
                )}
            >
                <div className={cx('hidden h-9 items-center justify-between gap-2 md:flex', mini && 'md:flex-col md:h-auto md:gap-3')}>
                    {mini ? tile : brand}
                    {toggle}
                </div>

                <div className={mini ? 'md:hidden' : ''}>
                    <Finder onPick={() => setOpen(false)} />
                </div>

                {mini && (
                    <button
                        type="button"
                        aria-label="Search the store"
                        title="Search (⌘K)"
                        onClick={search}
                        className="hidden size-9 items-center justify-center rounded-xl text-white/70 ring-1 ring-white/10 hover:bg-white/5 hover:text-white md:flex"
                    >
                        <Search size={17} />
                    </button>
                )}

                <ul className="space-y-1">
                    {links.filter((link) => !link.needs || can(...link.needs)).map(({ to, label: text, icon: Icon, count }) => (
                        <li key={to} className="relative">
                            <Link
                                to={to}
                                onClick={() => setOpen(false)}
                                aria-current={active(to) ? 'page' : undefined}
                                aria-label={text}
                                title={mini ? text : undefined}
                                className={item(active(to))}
                            >
                                <Icon size={17} className={cx('shrink-0', active(to) && 'text-flame')} />
                                <span className={label}>{text}</span>
                                {count && meta?.stats?.[count] > 0 && (
                                    <>
                                        <span className={cx('ml-auto rounded-md bg-white/10 px-1.5 text-xs text-white', label)}>
                                            {meta.stats[count]}
                                        </span>
                                        {mini && <span className="absolute right-1 top-1 hidden size-2 rounded-full bg-flame md:block" />}
                                    </>
                                )}
                            </Link>
                        </li>
                    ))}
                </ul>

                <div className="mt-auto space-y-1">
                    <a href="/" aria-label="View site" title={mini ? 'View site' : undefined} className={item(false)}>
                        <ExternalLink size={17} className="shrink-0" />
                        <span className={label}>View site</span>
                    </a>
                    <p className={cx('px-3 text-xs text-white/35', label)}>v{meta?.version}</p>
                </div>
            </nav>

            <main className="min-h-[calc(100vh-3.5rem)] rounded-t-2xl bg-canvas md:my-2 md:mr-2 md:min-h-[calc(100vh-1rem)] md:rounded-2xl">
                {meta?.unguarded && (
                    <p role="alert" className="rounded-t-2xl bg-flame px-5 py-2.5 text-[13px] font-medium text-ink md:rounded-t-2xl">
                        Anyone who can reach this app can open this admin, because no guard is set and debug mode is on. Add a{' '}
                        <code className="font-mono">guard</code> to <code className="font-mono">config/shop.php</code> before you go live.
                    </p>
                )}
                {children}
            </main>
        </div>
    );
}
