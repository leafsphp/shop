import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Home, Menu, Package, Search, ShoppingBag, Users, X } from 'lucide-react';
import { api } from './api';
import { Link, navigate, usePath } from './router';
import { useStore } from './store';
import { cx, initials } from './ui';

const links = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/orders', label: 'Orders', icon: ShoppingBag, count: 'open_orders' },
    { to: '/products', label: 'Products', icon: Package },
    { to: '/customers', label: 'Customers', icon: Users },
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
                className="h-9 w-full rounded-xl bg-white/10 pl-9 pr-10 text-[13px] text-white outline-none ring-1 ring-white/15 placeholder:text-white/50 focus:ring-white/40"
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
    const { meta } = useStore();
    const [open, setOpen] = useState(false);

    const active = (to) => (to === '/' ? path === '/' : path.startsWith(to));

    return (
        <div className="min-h-screen pt-14 md:pl-60">
            <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 bg-frame px-3 text-white md:px-4">
                <Link to="/" className="flex min-w-0 items-center gap-2.5 md:w-56">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-flame to-ember text-xs font-bold text-white">
                        {initials(meta?.name)}
                    </span>
                    <span className="hidden truncate text-sm font-semibold sm:block">{meta?.name}</span>
                </Link>

                <div className="mx-auto w-full max-w-xl">
                    <Finder onPick={() => setOpen(false)} />
                </div>

                <a
                    href="/"
                    className="hidden h-8 shrink-0 items-center gap-2 rounded-lg px-2.5 font-medium text-white/80 hover:bg-white/10 hover:text-white md:flex md:w-56 md:justify-end"
                >
                    <ExternalLink size={15} />
                    View site
                </a>

                <button
                    type="button"
                    aria-label={open ? 'Close menu' : 'Open menu'}
                    onClick={() => setOpen(!open)}
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 md:hidden"
                >
                    {open ? <X size={19} /> : <Menu size={19} />}
                </button>
            </header>

            <nav
                aria-label="Admin"
                className={cx(
                    'fixed bottom-0 left-0 top-14 z-30 w-full flex-col bg-rail p-3 md:flex md:w-60 md:border-r',
                    open ? 'flex' : 'hidden',
                )}
            >
                <ul className="space-y-0.5">
                    {links.map(({ to, label, icon: Icon, count }) => (
                        <li key={to}>
                            <Link
                                to={to}
                                onClick={() => setOpen(false)}
                                aria-current={active(to) ? 'page' : undefined}
                                className={cx(
                                    'flex h-8 items-center gap-2.5 rounded-lg px-2.5 font-semibold',
                                    active(to) ? 'bg-hover text-ink shadow-pill' : 'text-ink/80 hover:bg-black/5 hover:text-ink',
                                )}
                            >
                                <Icon size={16} className={active(to) ? 'text-[#d97a14]' : ''} />
                                {label}
                                {count && meta?.stats?.[count] > 0 && (
                                    <span className="ml-auto rounded-md bg-black/10 px-1.5 text-xs">{meta.stats[count]}</span>
                                )}
                            </Link>
                        </li>
                    ))}
                </ul>

                <div className="mt-auto space-y-0.5">
                    <a
                        href="/"
                        className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 font-semibold text-ink/80 hover:bg-black/5 hover:text-ink md:hidden"
                    >
                        <ExternalLink size={16} />
                        View site
                    </a>
                    <p className="px-2.5 text-xs text-subtle">v{meta?.version}</p>
                </div>
            </nav>

            <main>{children}</main>
        </div>
    );
}
