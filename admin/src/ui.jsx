import { useEffect } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Link } from './router';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const buttonTones = {
    primary:
        'bg-ink bg-[linear-gradient(180deg,rgb(48_48_48/0)_63%,rgb(255_255_255/0.15)_100%)] text-white shadow-button-primary hover:bg-[#1a1a1a] disabled:bg-neutral-300 disabled:bg-none disabled:shadow-none',
    secondary: 'bg-white text-ink shadow-button hover:bg-hover disabled:text-neutral-400 disabled:shadow-none disabled:bg-black/5',
    accent: 'bg-flame text-ink shadow-button hover:brightness-95',
    plain: 'text-ink hover:bg-black/5',
    danger: 'bg-white text-[#8e1f0b] shadow-button hover:bg-red-50',
};

export function Button({ tone = 'secondary', to, href, className, children, ...props }) {
    const classes = cx(
        'inline-flex h-7 items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition active:translate-y-px',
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
        <section className={cx('rounded-xl bg-white shadow-card', className)}>
            {title && (
                <header className="flex items-start justify-between gap-3 px-4 pt-4">
                    <div>
                        <h2 className="text-sm font-semibold">{title}</h2>
                        {text && <p className="mt-0.5 text-subtle">{text}</p>}
                    </div>
                    {action}
                </header>
            )}
            <div className={flush ? '' : 'p-4'}>{children}</div>
        </section>
    );
}

/** A card in a side column */
export function Aside({ title, action, children }) {
    return (
        <section className="mb-4 rounded-xl bg-white p-4 shadow-card last:mb-0">
            {title && (
                <header className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">{title}</h2>
                    {action}
                </header>
            )}
            {children}
        </section>
    );
}

export function Page({ title, text, badge, back, actions, narrow = false, children }) {
    return (
        <div className={cx('mx-auto w-full px-4 pb-16 pt-5 sm:px-6', narrow ? 'max-w-[62.375rem]' : 'max-w-[80rem]')}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                    {back && (
                        <Link
                            to={back}
                            aria-label="Back"
                            className="mt-px flex size-7 shrink-0 items-center justify-center rounded-lg text-subtle hover:bg-black/5 hover:text-ink"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                    )}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {title && <h1 className="text-xl font-bold tracking-tight">{title}</h1>}
                            {badge}
                        </div>
                        {text && <p className="mt-0.5 text-subtle">{text}</p>}
                    </div>
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>

            {children}
        </div>
    );
}

const badgeTones = {
    default: 'bg-black/[0.06] text-[#616161]',
    success: 'bg-[#b6f48e] text-[#0d4f1a]',
    info: 'bg-sky-100 text-sky-800',
    attention: 'bg-[#ffe89a] text-[#4f4700]',
    warning: 'bg-flame/30 text-[#5e3200]',
    critical: 'bg-ember/15 text-[#8e1f0b]',
};

/**
 * A status pill. `progress` draws the small circle Shopify uses to show how
 * far along something is: empty, half or full.
 */
export function Badge({ tone = 'default', progress, children }) {
    return (
        <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium whitespace-nowrap', badgeTones[tone])}>
            {progress && (
                <span
                    aria-hidden="true"
                    className={cx(
                        'size-2 rounded-full border-[1.5px] border-current',
                        progress === 'complete' && 'bg-current',
                        progress === 'partial' && 'bg-[linear-gradient(to_top,currentColor_50%,transparent_50%)]',
                    )}
                />
            )}
            {children}
        </span>
    );
}

const statuses = {
    active: { tone: 'success', label: 'Active' },
    archived: { tone: 'default', label: 'Archived' },
    paused: { tone: 'default', label: 'Paused' },
    unpaid: { tone: 'warning', label: 'Payment pending', progress: 'incomplete' },
    pending: { tone: 'warning', label: 'Payment pending', progress: 'incomplete' },
    paid: { tone: 'default', label: 'Paid', progress: 'complete' },
    completed: { tone: 'default', label: 'Fulfilled', progress: 'complete' },
    cancelled: { tone: 'default', label: 'Canceled' },
    failed: { tone: 'critical', label: 'Payment failed' },
    sent: { tone: 'default', label: 'Sent' },
};

export function Status({ value }) {
    const { tone, label, progress } = statuses[value] ?? { tone: 'default', label: value ? value[0].toUpperCase() + value.slice(1) : '' };

    return (
        <Badge tone={tone} progress={progress}>
            {label}
        </Badge>
    );
}

/** A message at the top of a page: what happened, and what to do about it */
export function Banner({ tone = 'warning', title, children }) {
    const head = { warning: 'bg-flame text-ink', critical: 'bg-ember text-white', info: 'bg-sky-200 text-sky-950' }[tone];

    return (
        <section role="alert" className="overflow-hidden rounded-xl bg-white shadow-card">
            <h2 className={cx('px-4 py-2.5 text-[13px] font-semibold', head)}>{title}</h2>
            <div className="p-4">{children}</div>
        </section>
    );
}

export function Field({ label, error, hint, children }) {
    return (
        <label className="block">
            {label && <span className="mb-1 block">{label}</span>}
            {children}
            {hint && !error && <span className="mt-1 block text-[13px] text-subtle">{hint}</span>}
            {error && <span className="mt-1 block text-[13px] text-[#8e1f0b]">{error}</span>}
        </label>
    );
}

const control =
    'w-full rounded-lg bg-[#fdfdfd] px-3 text-[13px] shadow-[inset_0_0_0_1px_#8a8a8a] outline-none placeholder:text-neutral-400 hover:bg-hover focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--color-ink)]';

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
                <span className="block">{label}</span>
                {hint && <span className="block text-[13px] text-subtle">{hint}</span>}
            </span>
        </label>
    );
}

/** The views above a list: All, Unfulfilled, Unpaid and so on */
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
                        'h-7 shrink-0 rounded-lg px-3 text-xs',
                        value === option.value ? 'bg-black/[0.08] font-semibold text-ink' : 'font-medium text-subtle hover:bg-black/5 hover:text-ink',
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
                <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-wash text-subtle ring-1 ring-black/5">
                    <Icon size={24} />
                </div>
            )}
            <h3 className="text-base font-semibold">{title}</h3>
            {text && <p className="mt-1 max-w-sm text-subtle">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function Loading() {
    return (
        <div className="space-y-3 p-4" aria-busy="true">
            {[0, 1, 2].map((row) => (
                <div key={row} className="h-9 animate-pulse rounded-lg bg-wash" />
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
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:pt-24">
            <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[38.75rem] overflow-hidden rounded-2xl bg-white shadow-2xl">
                <header className="flex items-center justify-between border-b bg-[#f3f3f3] py-2.5 pl-4 pr-2.5">
                    <h2 className="text-sm font-semibold">{title}</h2>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="flex size-7 items-center justify-center rounded-lg text-subtle hover:bg-black/5 hover:text-ink"
                    >
                        <X size={17} />
                    </button>
                </header>
                <div className="space-y-4 p-4">{children}</div>
                {footer && <footer className="flex justify-end gap-2 border-t px-4 py-3">{footer}</footer>}
            </div>
        </div>
    );
}

export const Th = ({ children, className }) => (
    <th className={cx('px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-subtle first:pl-4 last:pr-4', className)}>{children}</th>
);

export const Td = ({ children, className }) => <td className={cx('whitespace-nowrap px-3 py-2.5 first:pl-4 last:pr-4', className)}>{children}</td>;

export function Table({ head, children }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead className="border-y bg-wash">
                    <tr>{head}</tr>
                </thead>
                <tbody className="divide-y">{children}</tbody>
            </table>
        </div>
    );
}

/** A quiet round tile behind an icon */
export function IconTile({ icon: Icon, size = 'size-10' }) {
    return (
        <span className={cx('flex shrink-0 items-center justify-center rounded-lg bg-wash text-subtle ring-1 ring-black/5', size)}>
            <Icon size={16} />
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

export function Avatar({ name, size = 'size-8' }) {
    return (
        <span className={cx('flex shrink-0 items-center justify-center rounded-lg bg-flame/20 text-xs font-semibold text-[#8a4b00]', size)}>
            {initials(name)}
        </span>
    );
}

/** Label and value rows, as in an order's payment summary */
export function Rows({ children }) {
    return <dl className="space-y-2">{children}</dl>;
}

export function Row({ label, note, strong = false, children }) {
    return (
        <div className={cx('grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-baseline gap-3', strong && 'font-semibold')}>
            <dt>{label}</dt>
            <dd className="truncate text-subtle">{note}</dd>
            <dd className="text-right tabular-nums">{children}</dd>
        </div>
    );
}

export { cx };
