import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Inbox, LogOut, Menu, Search, Tag, User, X } from 'lucide-react';
import { api, signOut } from './api';
import { channels, links, settings } from './nav';
import { Link, navigate, usePath } from './router';
import { useStore } from './store';
import { Banner, cx, initials } from './ui';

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
                ...products.map((item) => ({ to: `/products/${item.id}`, label: item.name, extra: `${item.sku ?? ''} ${item.barcode ?? ''}`, kind: 'Product', icon: Tag })),
                ...orders.map((item) => ({ to: `/orders/${item.id}`, label: `#${item.id} ${item.customer?.name ?? ''}`, kind: 'Order', icon: Inbox })),
                ...customers.map((item) => ({ to: `/customers/${item.id}`, label: item.name, extra: `${item.email ?? ''} ${item.phone ?? ''}`, kind: 'Customer', icon: User })),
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
        <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/70" />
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
                className="h-9 w-full rounded-xl bg-white/[0.12] pl-9 pr-10 text-sm text-white outline-none placeholder:text-white/60 hover:bg-white/[0.16] focus:bg-white/[0.16] focus:ring-1 focus:ring-white/40 [&::-webkit-search-cancel-button]:hidden"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-sans text-xs text-white/50">⌘K</kbd>

            {open && query.trim() && (
                <ul className="absolute inset-x-0 top-11 z-50 overflow-hidden rounded-xl bg-white py-1 text-ink shadow-2xl ring-1 ring-black/10">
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
    const panel = useRef(null);

    // the page scrolls inside the panel, so a new page starts at its top
    useEffect(() => {
        panel.current?.scrollTo(0, 0);
    }, [path]);

    const at = (to) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));
    const allowed = (link) => !link.needs || can(...link.needs);

    const row = (isActive, child = false) =>
        cx(
            'flex h-8 items-center gap-2.5 rounded-[10px] pr-2.5 text-sm font-medium',
            child ? 'pl-[38px]' : 'pl-2.5',
            isActive
                ? 'bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
                : cx('hover:bg-white/[0.07] hover:text-white', child ? 'text-white/55' : 'text-white/85'),
        );

    const entry = ({ to, label, icon: Icon, count, children: kids = [] }) => {
        const shownKids = kids.filter(allowed);
        const expanded = at(to) || shownKids.some((kid) => at(kid.to));

        return (
            <li key={to}>
                <Link to={to} onClick={() => setOpen(false)} aria-current={at(to) ? 'page' : undefined} className={row(at(to))}>
                    <Icon size={17} className="shrink-0" />
                    <span className="truncate">{label}</span>
                    {count && meta?.stats?.[count] > 0 && (
                        <span className="ml-auto rounded-md bg-white/[0.14] px-1.5 text-xs font-medium text-white">{meta.stats[count]}</span>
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

    const tile = (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-flame to-ember text-[11px] font-bold text-white">
            {initials(meta?.name)}
        </span>
    );

    return (
        <div className="flex h-dvh flex-col bg-frame md:flex-row">
            <header className="flex h-12 shrink-0 items-center gap-2.5 px-3 md:hidden">
                <button
                    type="button"
                    aria-label={open ? 'Close menu' : 'Open menu'}
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10"
                >
                    {open ? <X size={18} /> : <Menu size={18} />}
                </button>
                {tile}
                <span className="truncate text-sm font-semibold text-white">{meta?.name}</span>
            </header>

            <nav
                aria-label="Admin"
                className={cx('min-h-0 w-full shrink-0 flex-col overflow-y-auto px-3 pb-3 md:flex md:w-[15.5rem] md:pt-3', open ? 'flex flex-1' : 'hidden')}
            >
                <div className="mb-3 hidden h-9 items-center justify-between pl-1 md:flex">
                    <Link to="/" aria-label="Home">
                        {tile}
                    </Link>
                    {/* a standalone store has no pages of its own at "/", so it links out only when told where the shop is */}
                    {(!meta?.standalone || meta?.store_url) && (
                        <a
                            href={meta?.store_url || '/'}
                            aria-label="View store"
                            title="View store"
                            className="flex size-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
                        >
                            <ExternalLink size={16} />
                        </a>
                    )}
                </div>

                <Finder />

                <ul className="mt-4 space-y-0.5">{links.filter(allowed).map(entry)}</ul>

                {shownChannels.length > 0 && (
                    <>
                        <p className="mb-1.5 mt-6 px-2.5 text-[13px] font-medium text-white/55">Sales channels</p>
                        <ul className="space-y-0.5">{shownChannels.map(entry)}</ul>
                    </>
                )}

                <ul className="mt-auto space-y-0.5 pt-6">
                    {can('products.read', 'inventory.adjust', 'staff.manage', 'settings') && entry(settings)}
                    <li className="flex h-9 items-center gap-2.5 pl-1.5 pr-2.5">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.14] text-[10px] font-bold text-white">
                            {initials(meta?.name)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-white/85">{meta?.name}</span>
                        <span className="shrink-0 text-[11px] text-white/40">v{meta?.version}</span>
                    </li>
                    {meta?.standalone && (
                        <li>
                            <button type="button" onClick={signOut} className={cx(row(false), 'w-full text-left')}>
                                <LogOut size={17} className="shrink-0" />
                                <span className="truncate">Sign out{meta?.user ? `, ${meta.user}` : ''}</span>
                            </button>
                        </li>
                    )}
                </ul>
            </nav>

            <main
                ref={panel}
                className={cx(
                    'relative min-h-0 min-w-0 flex-1 overflow-y-auto rounded-t-[20px] bg-white md:my-1.5 md:mr-1.5 md:rounded-[20px]',
                    open && 'hidden md:block',
                )}
            >
                {saveBar && (
                    <div className="sticky top-3 z-30 mx-auto mb-1 flex h-0 justify-center px-4">
                        <div
                            role="region"
                            aria-label="Unsaved changes"
                            className="flex h-11 w-full max-w-md items-center justify-between gap-3 rounded-full bg-frame pl-5 pr-1.5 shadow-xl"
                        >
                            <p className="truncate text-sm font-semibold text-white">Unsaved changes</p>
                            <div className="flex shrink-0 gap-1.5">
                                <button
                                    type="button"
                                    onClick={saveBar.onDiscard}
                                    disabled={saveBar.saving}
                                    className="h-8 rounded-full bg-white/15 px-3.5 text-[13px] font-semibold text-white hover:bg-white/25"
                                >
                                    Discard
                                </button>
                                <button
                                    type="button"
                                    onClick={saveBar.onSave}
                                    disabled={saveBar.saving}
                                    className="h-8 rounded-full bg-white px-3.5 text-[13px] font-semibold text-ink hover:bg-neutral-200 disabled:opacity-60"
                                >
                                    {saveBar.saving ? 'Saving' : 'Save'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {meta?.unguarded && (
                    <div className="px-4 pt-4 sm:px-6">
                        <Banner title="This admin is open to anyone">
                            No guard is set and debug mode is on, so anyone who can reach this app can open the admin. Add a{' '}
                            <code className="font-mono">guard</code> to <code className="font-mono">config/shop.php</code> before you go live.
                        </Banner>
                    </div>
                )}
                {children}
            </main>
        </div>
    );
}
