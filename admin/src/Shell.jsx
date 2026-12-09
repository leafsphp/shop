import { useState } from 'react';
import { Home, Menu, Package, ShoppingBag, Users, X } from 'lucide-react';
import { Link, usePath } from './router';
import { useStore } from './store';
import { cx } from './ui';

const links = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/orders', label: 'Orders', icon: ShoppingBag, count: 'open_orders' },
    { to: '/products', label: 'Products', icon: Package },
    { to: '/customers', label: 'Customers', icon: Users },
];

export default function Shell({ children }) {
    const path = usePath();
    const { meta } = useStore();
    const [open, setOpen] = useState(false);

    const active = (to) => (to === '/' ? path === '/' : path.startsWith(to));
    const initials = (meta?.name ?? '')
        .split(' ')
        .map((word) => word[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    return (
        <div className="min-h-screen">
            <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 bg-topbar px-4 text-white">
                <button
                    type="button"
                    aria-label={open ? 'Close menu' : 'Open menu'}
                    onClick={() => setOpen(!open)}
                    className="flex size-8 items-center justify-center rounded-lg hover:bg-white/10 md:hidden"
                >
                    {open ? <X size={18} /> : <Menu size={18} />}
                </button>
                <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-500 text-[11px] font-bold text-black">
                    {initials}
                </div>
                <span className="text-sm font-semibold">{meta?.name}</span>
                <a href="/" className="ml-auto rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10">
                    View site
                </a>
            </header>

            <nav
                aria-label="Admin"
                className={cx(
                    'fixed bottom-0 left-0 top-14 z-20 w-60 flex-col bg-sidebar p-3 md:flex',
                    open ? 'flex shadow-2xl' : 'hidden',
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
                                    'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-semibold',
                                    active(to) ? 'bg-white text-ink shadow-sm' : 'text-neutral-600 hover:bg-black/5',
                                )}
                            >
                                <Icon size={16} />
                                {label}
                                {count && meta?.stats?.[count] > 0 && (
                                    <span className="ml-auto rounded-md bg-neutral-300/70 px-1.5 text-xs font-medium">
                                        {meta.stats[count]}
                                    </span>
                                )}
                            </Link>
                        </li>
                    ))}
                </ul>
                <p className="mt-auto px-2.5 text-xs text-neutral-500">v{meta?.version}</p>
            </nav>

            <main className="pt-14 md:pl-60">{children}</main>
        </div>
    );
}
