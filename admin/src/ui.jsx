import { useEffect } from 'react';
import { Check, ChevronLeft, CircleDashed, Clock, Home, Package, ShoppingBag, Users, X } from 'lucide-react';
import { Link, usePath } from './router';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const buttonTones = {
    primary: 'bg-ink text-white shadow-pill hover:bg-black disabled:bg-neutral-400',
    secondary: 'bg-white text-ink shadow-pill hover:bg-hover disabled:text-neutral-400',
    accent: 'bg-flame text-ink shadow-pill hover:brightness-95',
    plain: 'text-ink hover:bg-black/5',
    danger: 'bg-white text-ember shadow-pill hover:bg-red-50',
};

export function Button({ tone = 'secondary', to, href, className, children, ...props }) {
    const classes = cx(
        'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition',
        buttonTones[tone],
        className,
    );

    if (to) {
        return (
            <Link to={to} className={classes}>
                {children}
            </Link>
        );
    }

    if (href) {
        return (
            <a href={href} className={classes} {...props}>
                {children}
            </a>
        );
    }

    return (
        <button type="button" className={classes} {...props}>
            {children}
        </button>
    );
}

export function Card({ title, text, action, className, flush = false, children }) {
    return (
        <section className={cx('rounded-2xl bg-white shadow-card', className)}>
            {title && (
                <header className="flex items-start justify-between gap-3 px-5 pt-5">
                    <div>
                        <h2 className="font-semibold">{title}</h2>
                        {text && <p className="mt-0.5 text-subtle">{text}</p>}
                    </div>
                    {action}
                </header>
            )}
            <div className={flush ? '' : 'p-5'}>{children}</div>
        </section>
    );
}

/** A section of a side column: no box, just a rule above it */
export function Aside({ title, children }) {
    return (
        <section className="border-t py-5 first:border-t-0 first:pt-0">
            {title && <h2 className="mb-3 font-semibold">{title}</h2>}
            {children}
        </section>
    );
}

const sections = {
    orders: { label: 'Orders', icon: ShoppingBag },
    products: { label: 'Products', icon: Package },
    customers: { label: 'Customers', icon: Users },
};

export function Page({ title, text, badge, back, actions, narrow = false, children }) {
    const path = usePath();
    const section = sections[path.split('/')[1]] ?? { label: 'Home', icon: Home };
    const Icon = section.icon;

    return (
        <div className="px-4 pb-16 sm:px-8">
            <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 text-subtle">
                    {back && (
                        <Link
                            to={back}
                            aria-label="Back"
                            className="flex size-9 items-center justify-center rounded-full bg-white text-ink shadow-pill hover:bg-hover"
                        >
                            <ChevronLeft size={18} />
                        </Link>
                    )}
                    <Icon size={17} />
                    <span className="font-medium text-ink">{section.label}</span>
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>

            <div className={cx('mx-auto w-full pt-4', narrow ? 'max-w-5xl' : 'max-w-6xl')}>
                {title && (
                    <div className="mb-7">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
                            {badge}
                        </div>
                        {text && <p className="mt-1.5 text-base text-subtle">{text}</p>}
                    </div>
                )}
                {children}
            </div>
        </div>
    );
}

const statuses = {
    active: { tone: 'bg-[#b6f48e] text-[#0d4f1a]' },
    archived: { tone: 'bg-neutral-200 text-neutral-700' },
    pending: { tone: 'bg-flame/20 text-[#9a5300]', icon: Clock },
    paid: { tone: 'bg-sky-100 text-sky-800', icon: Check },
    completed: { tone: 'bg-[#b6f48e] text-[#0d4f1a]', icon: Check },
    cancelled: { tone: 'bg-neutral-200 text-neutral-700', icon: X },
    failed: { tone: 'bg-ember/15 text-[#a3221e]', icon: CircleDashed },
};

export function Status({ value }) {
    const { tone, icon: Icon } = statuses[value] ?? statuses.archived;

    return (
        <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[13px] font-medium', tone)}>
            {Icon && <Icon size={12} strokeWidth={2.5} />}
            {value?.[0]?.toUpperCase() + value?.slice(1)}
        </span>
    );
}

export function Field({ label, error, hint, children }) {
    return (
        <label className="block">
            {label && <span className="mb-1.5 block font-medium">{label}</span>}
            {children}
            {hint && !error && <span className="mt-1 block text-[13px] text-subtle">{hint}</span>}
            {error && <span className="mt-1 block text-[13px] text-ember">{error}</span>}
        </label>
    );
}

const control =
    'w-full rounded-xl bg-white px-3.5 text-sm shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14),0_1px_1px_rgb(0_0_0/0.04)] outline-none placeholder:text-neutral-400 focus:shadow-[inset_0_0_0_2px_var(--color-ink)]';

export function Input({ className, ...props }) {
    return <input className={cx(control, 'h-10', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
    return <textarea className={cx(control, 'py-2.5', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
    return (
        <select className={cx(control, 'h-10', className)} {...props}>
            {children}
        </select>
    );
}

export function Checkbox({ label, hint, ...props }) {
    return (
        <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 size-4 rounded accent-ink" {...props} />
            <span>
                <span className="block">{label}</span>
                {hint && <span className="block text-[13px] text-subtle">{hint}</span>}
            </span>
        </label>
    );
}

export function Tabs({ value, onChange, options }) {
    return (
        <div className="flex gap-1 overflow-x-auto" role="tablist">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={value === option.value}
                    onClick={() => onChange(option.value)}
                    className={cx(
                        'h-8 shrink-0 rounded-full px-3.5 font-medium',
                        value === option.value ? 'bg-ink text-white' : 'text-subtle hover:bg-wash',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

export function Empty({ icon: Icon, title, text, action }) {
    return (
        <div className="flex flex-col items-center px-6 py-16 text-center">
            {Icon && (
                <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-ink text-flame">
                    <Icon size={22} />
                </div>
            )}
            <h3 className="text-lg font-bold tracking-tight">{title}</h3>
            {text && <p className="mt-1 max-w-sm text-subtle">{text}</p>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}

export function Loading() {
    return (
        <div className="space-y-3 p-5" aria-busy="true">
            {[0, 1, 2].map((row) => (
                <div key={row} className="h-10 animate-pulse rounded-xl bg-wash" />
            ))}
        </div>
    );
}

export function Modal({ title, onClose, footer, children }) {
    useEffect(() => {
        const close = (event) => event.key === 'Escape' && onClose();

        window.addEventListener('keydown', close);

        return () => window.removeEventListener('keydown', close);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:pt-24">
            <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
                <header className="flex items-center justify-between px-5 pt-5">
                    <h2 className="text-lg font-bold tracking-tight">{title}</h2>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="flex size-8 items-center justify-center rounded-full text-subtle hover:bg-black/5"
                    >
                        <X size={17} />
                    </button>
                </header>
                <div className="space-y-4 p-5">{children}</div>
                {footer && <footer className="flex justify-end gap-2 px-5 pb-5">{footer}</footer>}
            </div>
        </div>
    );
}

export const Th = ({ children, className }) => (
    <th className={cx('px-4 py-2.5 text-left font-medium text-subtle first:rounded-l-xl last:rounded-r-xl', className)}>
        {children}
    </th>
);

export const Td = ({ children, className }) => <td className={cx('whitespace-nowrap px-4 py-3', className)}>{children}</td>;

export function Table({ head, children }) {
    return (
        <div className="overflow-x-auto px-2 pb-2">
            <table className="w-full border-collapse">
                <thead className="bg-wash">
                    <tr>{head}</tr>
                </thead>
                <tbody className="divide-y">{children}</tbody>
            </table>
        </div>
    );
}

/** The dark tile with an orange icon from the original dashboard */
export function IconTile({ icon: Icon, size = 'size-10' }) {
    return (
        <span className={cx('flex shrink-0 items-center justify-center rounded-xl bg-ink text-flame', size)}>
            <Icon size={18} />
        </span>
    );
}

export const initials = (name = '') =>
    name
        .split(' ')
        .map((word) => word[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

export function Avatar({ name }) {
    return (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-flame/15 text-[13px] font-semibold text-[#b86400] ring-1 ring-flame/30">
            {initials(name)}
        </span>
    );
}

export { cx };
