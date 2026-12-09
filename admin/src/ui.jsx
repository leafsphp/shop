import { useEffect } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link } from './router';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const buttonTones = {
    primary: 'bg-ink text-white shadow-sm hover:bg-black disabled:bg-neutral-400',
    secondary: 'border bg-white text-ink shadow-sm hover:bg-hover disabled:text-neutral-400',
    plain: 'text-ink hover:bg-black/5',
    danger: 'border border-red-200 bg-white text-red-700 shadow-sm hover:bg-red-50',
};

export function Button({ tone = 'secondary', to, className, children, ...props }) {
    const classes = cx(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold whitespace-nowrap transition-colors',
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

    return (
        <button type="button" className={classes} {...props}>
            {children}
        </button>
    );
}

export function Card({ title, action, className, flush = false, children }) {
    return (
        <section className={cx('rounded-xl border bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]', className)}>
            {title && (
                <header className="flex items-center justify-between px-4 pt-4">
                    <h2 className="text-[13px] font-semibold">{title}</h2>
                    {action}
                </header>
            )}
            <div className={flush ? '' : 'p-4'}>{children}</div>
        </section>
    );
}

export function Page({ title, back, actions, narrow = false, children }) {
    return (
        <div className={cx('mx-auto w-full px-4 py-6 sm:px-6', narrow ? 'max-w-4xl' : 'max-w-6xl')}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    {back && (
                        <Link
                            to={back}
                            aria-label="Back"
                            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-subtle hover:bg-black/5"
                        >
                            <ChevronLeft size={18} />
                        </Link>
                    )}
                    <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
                </div>
                {actions && <div className="flex items-center gap-2">{actions}</div>}
            </div>
            {children}
        </div>
    );
}

const badgeTones = {
    neutral: 'bg-neutral-200/70 text-neutral-700',
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-800',
    blue: 'bg-sky-100 text-sky-800',
};

export function Badge({ tone = 'neutral', children }) {
    return (
        <span className={cx('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium', badgeTones[tone])}>
            {children}
        </span>
    );
}

const statusTones = {
    active: 'green',
    archived: 'neutral',
    pending: 'amber',
    paid: 'blue',
    completed: 'green',
    cancelled: 'neutral',
    failed: 'red',
};

export function Status({ value }) {
    return <Badge tone={statusTones[value] ?? 'neutral'}>{value?.[0]?.toUpperCase() + value?.slice(1)}</Badge>;
}

export function Field({ label, error, hint, children }) {
    return (
        <label className="block">
            {label && <span className="mb-1 block text-[13px] font-medium">{label}</span>}
            {children}
            {hint && !error && <span className="mt-1 block text-xs text-subtle">{hint}</span>}
            {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
        </label>
    );
}

const control =
    'w-full rounded-lg border border-neutral-400/70 bg-white px-3 text-[13px] outline-none placeholder:text-neutral-400 focus:border-ink focus:ring-1 focus:ring-ink';

export function Input({ className, ...props }) {
    return <input className={cx(control, 'h-8', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
    return <textarea className={cx(control, 'py-2', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
    return (
        <select className={cx(control, 'h-8', className)} {...props}>
            {children}
        </select>
    );
}

export function Checkbox({ label, hint, ...props }) {
    return (
        <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 rounded accent-ink" {...props} />
            <span>
                <span className="block text-[13px]">{label}</span>
                {hint && <span className="block text-xs text-subtle">{hint}</span>}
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
                        'h-7 shrink-0 rounded-lg px-3 text-[13px] font-medium',
                        value === option.value ? 'bg-neutral-200/80 text-ink' : 'text-subtle hover:bg-neutral-100',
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
        <div className="flex flex-col items-center px-6 py-14 text-center">
            {Icon && (
                <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-neutral-100 text-subtle">
                    <Icon size={20} />
                </div>
            )}
            <h3 className="text-sm font-semibold">{title}</h3>
            {text && <p className="mt-1 max-w-sm text-subtle">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function Loading() {
    return (
        <div className="space-y-3 p-4" aria-busy="true">
            {[0, 1, 2].map((row) => (
                <div key={row} className="h-9 animate-pulse rounded-lg bg-neutral-100" />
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
        <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:pt-24">
            <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
                <header className="flex items-center justify-between border-b bg-neutral-50 px-4 py-3 rounded-t-xl">
                    <h2 className="text-sm font-semibold">{title}</h2>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="flex size-7 items-center justify-center rounded-lg text-subtle hover:bg-black/5"
                    >
                        <X size={16} />
                    </button>
                </header>
                <div className="space-y-4 p-4">{children}</div>
                {footer && <footer className="flex justify-end gap-2 border-t px-4 py-3">{footer}</footer>}
            </div>
        </div>
    );
}

export const Th = ({ children, className }) => (
    <th className={cx('px-4 py-2 text-left text-xs font-medium text-subtle', className)}>{children}</th>
);

export const Td = ({ children, className }) => <td className={cx('whitespace-nowrap px-4 py-2.5', className)}>{children}</td>;

export function Table({ head, children }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead className="border-y bg-neutral-50">
                    <tr>{head}</tr>
                </thead>
                <tbody className="divide-y">{children}</tbody>
            </table>
        </div>
    );
}

export { cx };
