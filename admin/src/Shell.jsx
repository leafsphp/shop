import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, ExternalLink, File, Inbox, LogOut, Menu, Search, Tag, User, X } from 'lucide-react';
import { api, signOut } from './api';
import { channels, links, settings } from './nav';
import { Link, navigate, usePath } from './router';
import { useStore } from './store';
import { Banner, cx, initials } from './ui';

const kinds = [
    { key: 'customer', label: 'Customers', icon: User },
    { key: 'order', label: 'Orders', icon: Inbox },
    { key: 'product', label: 'Products', icon: Tag },
    { key: 'page', label: 'Pages', icon: File },
];

/**
 * Search across products, orders, customers and the admin's own pages.
 * The sidebar shows a button; pressing it, or Cmd/Ctrl K, opens a search
 * window. The lists load the first time it opens and are filtered in the
 * browser after that.
 */
function Finder({ pages }) {
    const { meta } = useStore();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState(null);
    const [index, setIndex] = useState(null);
    const [at, setAt] = useState(0);
    const input = useRef(null);
    const list = useRef(null);

    const load = () => {
        if (index) {
            return;
        }

        const fetchList = (path) => api.get(path).catch(() => []);

        Promise.all([fetchList('/products'), fetchList('/orders'), fetchList('/customers')]).then(([products, orders, customers]) =>
            setIndex([
                ...customers.map((item) => ({ kind: 'customer', to: `/customers/${item.id}`, label: item.name, note: item.email || item.phone || '', extra: `${item.email ?? ''} ${item.phone ?? ''}` })),
                ...orders.map((item) => ({ kind: 'order', to: `/orders/${item.id}`, label: `#${item.id}`, note: item.customer?.name ?? '', extra: item.customer?.name ?? '' })),
                ...products.map((item) => ({ kind: 'product', to: `/products/${item.id}`, label: item.name, note: item.sku ?? '', extra: `${item.sku ?? ''} ${item.barcode ?? ''}` })),
            ]),
        );
    };

    const show = () => {
        load();
        setOpen(true);
    };

    const hide = () => {
        setOpen(false);
        setQuery('');
        setKind(null);
        setAt(0);
    };

    useEffect(() => {
        const shortcut = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                show();
            }
        };

        window.addEventListener('keydown', shortcut);

        return () => window.removeEventListener('keydown', shortcut);
    }, [index]);

    useEffect(() => {
        if (open) {
            input.current?.focus();
        }
    }, [open]);

    const results = useMemo(() => {
        const needle = query.trim().toLowerCase().replace(/^#/, '');
        const all = [...pages.map((page) => ({ kind: 'page', to: page.to, label: page.label, note: 'Page', extra: '' })), ...(index ?? [])];

        if (!needle && !kind) {
            return [];
        }

        return all
            .filter((item) => (!kind || item.kind === kind) && (!needle || `${item.label} ${item.extra}`.toLowerCase().includes(needle)))
            .slice(0, 30);
    }, [query, kind, index, pages]);

    useEffect(() => setAt(0), [query, kind]);

    useEffect(() => {
        list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [at]);

    const pick = (item) => {
        hide();
        navigate(item.to);
    };

    const keys = (event) => {
        if (event.key === 'Escape') {
            hide();
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            setAt((value) => Math.min(value + 1, results.length - 1));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setAt((value) => Math.max(value - 1, 0));
        } else if (event.key === 'Enter' && results[at]) {
            pick(results[at]);
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={show}
                aria-haspopup="dialog"
                className="flex h-9 w-full items-center gap-2 rounded-xl bg-white/[0.12] px-3 text-left text-sm text-white/60 hover:bg-white/[0.16]"
            >
                <Search size={16} className="shrink-0 text-white/70" />
                <span className="flex-1">Search</span>
                <kbd className="font-sans text-xs text-white/50">⌘K</kbd>
            </button>

            {open && (
                <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 sm:pt-[12vh]" onMouseDown={hide}>
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Search"
                        onMouseDown={(event) => event.stopPropagation()}
                        className="flex max-h-[min(38rem,84vh)] w-full max-w-[42rem] flex-col overflow-hidden rounded-3xl bg-white text-ink shadow-2xl"
                    >
                        <div className="flex items-center gap-3 border-b px-5">
                            <Search size={18} className="shrink-0" />
                            <input
                                ref={input}
                                type="search"
                                role="combobox"
                                aria-expanded="true"
                                aria-controls="finder-results"
                                aria-label="Search the store"
                                placeholder="Search"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                onKeyDown={keys}
                                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-neutral-400 [&::-webkit-search-cancel-button]:hidden"
                            />
                            <button
                                type="button"
                                aria-label="Close search"
                                onClick={hide}
                                className="flex size-8 shrink-0 items-center justify-center rounded-full text-subtle hover:bg-wash hover:text-ink"
                            >
                                <X size={17} />
                            </button>
                        </div>

                        <div className="flex flex-wrap gap-2 px-5 pt-4">
                            {kinds.map((option) => (
                                <button
                                    key={option.key}
                                    type="button"
                                    aria-pressed={kind === option.key}
                                    onClick={() => {
                                        setKind(kind === option.key ? null : option.key);
                                        input.current?.focus();
                                    }}
                                    className={cx(
                                        'h-8 rounded-lg px-3 text-sm font-medium',
                                        kind === option.key ? 'bg-ink text-white' : 'bg-wash text-ink hover:bg-[#ebebeb]',
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>

                        <div ref={list} id="finder-results" role="listbox" className="min-h-[22rem] flex-1 overflow-y-auto px-3 py-3">
                            {results.length === 0 ? (
                                <p className="flex h-[20rem] items-center justify-center px-4 text-center text-[15px]">
                                    {query.trim() || kind
                                        ? index
                                            ? 'No results found'
                                            : 'Searching'
                                        : `Find anything in ${meta?.name ?? 'your store'}`}
                                </p>
                            ) : (
                                results.map((item, position) => {
                                    const Icon = kinds.find((option) => option.key === item.kind).icon;

                                    return (
                                        <button
                                            key={`${item.kind}-${item.to}`}
                                            type="button"
                                            role="option"
                                            aria-selected={position === at}
                                            onMouseEnter={() => setAt(position)}
                                            onClick={() => pick(item)}
                                            className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', position === at && 'bg-wash')}
                                        >
                                            <Icon size={16} className="shrink-0 text-subtle" />
                                            <span className="truncate font-medium">{item.label}</span>
                                            <span className="ml-auto truncate pl-3 text-[13px] text-subtle">{item.note}</span>
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t px-5 py-3 text-sm text-subtle">
                            <span className={results[at] ? 'text-ink' : ''}>Open</span>
                            <kbd className="flex size-7 items-center justify-center rounded-md bg-wash">
                                <CornerDownLeft size={14} />
                            </kbd>
                        </div>
                    </div>
                </div>
            )}
        </>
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

    // every page this person may open, for the search window
    const pages = useMemo(
        () =>
            [...links, ...links.flatMap((link) => link.children ?? []), ...channels, settings]
                .filter(allowed)
                .map(({ to, label }) => ({ to, label })),
        [meta],
    );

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

                <Finder pages={pages} />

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
