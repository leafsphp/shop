import { useEffect } from 'react';
import { Calendar, Check, ChevronLeft, ChevronsUpDown, Minus, Search, X } from 'lucide-react';
import { sectionIcon, sectionName } from './nav';
import { Link, usePath } from './router';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const buttonTones = {
    primary: 'bg-[#1a1a1a] text-white shadow-button-primary hover:bg-black disabled:bg-neutral-300 disabled:shadow-none',
    secondary: 'bg-white text-ink shadow-button hover:bg-wash disabled:text-neutral-400 disabled:shadow-none disabled:bg-black/5',
    accent: 'bg-flame text-ink shadow-button hover:brightness-95',
    plain: 'text-ink hover:bg-black/5',
    danger: 'bg-white text-[#8e1f0b] shadow-button hover:bg-red-50',
};

export function Button({ tone = 'secondary', to, href, className, children, ...props }) {
    const classes = cx(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition active:translate-y-px',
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

/**
 * A bordered card. `bare` drops the border, for a list that sits straight
 * on the page the way Shopify's index tables do.
 */
export function Card({ title, text, action, className, flush = false, bare = false, children }) {
    if (bare) {
        return <section className={className}>{children}</section>;
    }

    return (
        <section className={cx('rounded-[18px] bg-white shadow-card', flush && 'overflow-hidden', className)}>
            {title && (
                <header className="flex items-start justify-between gap-3 px-5 pt-4">
                    <div>
                        <h2 className="text-[15px] font-semibold">{title}</h2>
                        {text && <p className="mt-0.5 text-subtle">{text}</p>}
                    </div>
                    {action}
                </header>
            )}
            <div className={flush ? '' : 'p-5'}>{children}</div>
        </section>
    );
}

/** A section in a side column. Sections are parted by a line, not boxed. */
export function Aside({ title, action, children }) {
    return (
        <section className="mb-5 border-b pb-5 last:mb-0 last:border-0 last:pb-0">
            {title && (
                <header className="mb-2.5 flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold">{title}</h2>
                    {action}
                </header>
            )}
            {children}
        </section>
    );
}

/**
 * A page inside the panel. The header is one quiet line: the section's icon
 * and the title on the left, the actions on the right. A page with `back`
 * shows where it sits, as in "Products / Milo 400g".
 */
export function Page({ title, text, badge, back, actions, headline = false, children }) {
    const Icon = sectionIcon(usePath());
    const parent = back ? sectionName(back) : null;

    return (
        <div className="w-full px-4 pb-16 pt-3.5 sm:px-6">
            <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="flex min-w-0 items-center gap-2.5">
                    {back && (
                        <Link
                            to={back}
                            aria-label="Back"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-button hover:bg-wash"
                        >
                            <ChevronLeft size={17} />
                        </Link>
                    )}
                    {Icon && <Icon size={17} className="shrink-0" />}
                    {parent && (
                        <>
                            <Link to={back} className="hidden shrink-0 font-medium text-subtle hover:text-ink sm:block">
                                {parent}
                            </Link>
                            {!headline && (
                                <span aria-hidden="true" className="hidden text-black/25 sm:block">
                                    /
                                </span>
                            )}
                        </>
                    )}
                    {title && !headline && <h1 className="truncate text-[15px] font-semibold">{title}</h1>}
                    {!headline && badge}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {headline && (
                <div className="mb-5 mt-1 flex flex-wrap items-center gap-3">
                    <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{title}</h1>
                    {badge}
                </div>
            )}
            {text && <p className={cx('mb-5 max-w-3xl text-subtle', headline ? '-mt-3' : '-mt-2')}>{text}</p>}

            {children}
        </div>
    );
}

/** A row of figures above a list, with the period they cover */
export function Stats({ period, items }) {
    return (
        <div className="mb-4 flex flex-wrap items-stretch gap-y-3">
            <p className="flex items-center gap-2 border-r pr-6 font-medium">
                <Calendar size={15} /> {period}
            </p>
            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 pl-6 lg:grid-cols-4">
                {items.map((item) => (
                    <div key={item.label}>
                        <dt className="truncate text-subtle">{item.label}</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums">{item.value}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

/** The bar above a list: pick a view, then search within it */
export function Toolbar({ views, view, onView, search, onSearch, label = 'Search and filter' }) {
    return (
        <div className="mb-2.5 flex h-11 items-center gap-1.5 rounded-2xl bg-white pl-2 pr-3.5 shadow-card focus-within:shadow-[0_0_0_2px_var(--color-ink)]">
            {views && (
                <label className="relative flex h-8 shrink-0 items-center rounded-lg hover:bg-wash">
                    <span className="sr-only">View</span>
                    <select
                        value={view}
                        onChange={(event) => onView(event.target.value)}
                        className="h-8 cursor-pointer appearance-none bg-transparent pl-2.5 pr-7 font-semibold outline-none [field-sizing:content]"
                    >
                        {views.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                    <ChevronsUpDown size={14} className="pointer-events-none absolute right-2" />
                </label>
            )}
            <Search size={16} className="ml-1.5 shrink-0 text-subtle" />
            <input
                type="search"
                aria-label={label}
                placeholder={label}
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle"
            />
        </div>
    );
}

const badgeTones = {
    default: 'bg-[#f0f0f0] text-ink',
    success: 'bg-[#a9f08a] text-[#0c4a1c]',
    info: 'bg-[#a8e4fb] text-[#004e75]',
    attention: 'bg-[#ffe873] text-[#4a4200]',
    warning: 'bg-flame text-[#4f2a00]',
    critical: 'bg-ember/20 text-[#8e1f0b]',
};

/**
 * A status label. `progress` draws the small dot Shopify uses to show how
 * far along something is: empty, half or full.
 */
export function Badge({ tone = 'default', progress, children }) {
    return (
        <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[13px] font-medium whitespace-nowrap', badgeTones[tone])}>
            {progress && (
                <span
                    aria-hidden="true"
                    className={cx(
                        'size-[7px] rounded-[2.5px] border-[1.5px] border-current',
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
    const look = { warning: 'bg-flame/15', critical: 'bg-ember/10', info: 'bg-sky-50' }[tone];
    const dot = { warning: 'bg-flame', critical: 'bg-ember', info: 'bg-sky-400' }[tone];

    return (
        <section role="alert" className={cx('flex gap-3 rounded-2xl px-4 py-3', look)}>
            <span aria-hidden="true" className={cx('mt-1.5 size-2 shrink-0 rounded-full', dot)} />
            <div className="min-w-0">
                <h2 className="font-semibold">{title}</h2>
                <div className="mt-0.5 text-ink/80">{children}</div>
            </div>
        </section>
    );
}

export function Field({ label, error, hint, children }) {
    return (
        <label className="block">
            {label && <span className="mb-1.5 block font-medium">{label}</span>}
            {children}
            {hint && !error && <span className="mt-1 block text-[13px] text-subtle">{hint}</span>}
            {error && <span className="mt-1 block text-[13px] text-[#8e1f0b]">{error}</span>}
        </label>
    );
}

const control =
    'w-full rounded-[10px] bg-white px-3 text-sm shadow-[inset_0_0_0_1px_#d0d0d0] outline-none placeholder:text-neutral-400 hover:shadow-[inset_0_0_0_1px_#9a9a9a] focus:shadow-[inset_0_0_0_2px_var(--color-ink)]';

export function Input({ className, ...props }) {
    return <input className={cx(control, 'h-9', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
    return <textarea className={cx(control, 'py-2', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
    return (
        <select className={cx(control, 'h-9', className)} {...props}>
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

/** An on/off switch with its label to the left */
export function Toggle({ label, hint, checked, onChange, strong = false }) {
    return (
        <label className="flex cursor-pointer items-start justify-between gap-4">
            <span className="min-w-0">
                <span className={cx('block', strong && 'text-[15px] font-semibold')}>{label}</span>
                {hint && <span className="mt-0.5 block text-[13px] text-subtle">{hint}</span>}
            </span>
            <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={onChange} />
            <span
                aria-hidden="true"
                className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-[#d4d4d4] transition peer-checked:bg-[#1a1a1a] peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-4"
            />
        </label>
    );
}

/** A choice between a few options, as one segmented control */
export function Tabs({ value, onChange, options }) {
    return (
        <div className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-wash p-0.5" role="tablist">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={value === option.value}
                    onClick={() => onChange(option.value)}
                    className={cx(
                        'h-7 shrink-0 rounded-full px-3 text-[13px]',
                        value === option.value ? 'bg-white font-semibold text-ink shadow-button' : 'font-medium text-subtle hover:text-ink',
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
            <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[38.75rem] overflow-hidden rounded-3xl bg-white shadow-2xl">
                <header className="flex items-center justify-between pb-1 pl-5 pr-3 pt-3">
                    <h2 className="text-[15px] font-semibold">{title}</h2>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="flex size-8 items-center justify-center rounded-full text-subtle hover:bg-black/5 hover:text-ink"
                    >
                        <X size={17} />
                    </button>
                </header>
                <div className="space-y-4 px-5 py-4">{children}</div>
                {footer && <footer className="flex justify-end gap-2 px-5 pb-4 pt-1">{footer}</footer>}
            </div>
        </div>
    );
}

export const Th = ({ children, className }) => (
    <th className={cx('bg-wash px-3 py-2.5 text-left text-[13px] font-medium whitespace-nowrap text-ink/75 first:rounded-l-xl first:pl-4 last:rounded-r-xl last:pr-4', className)}>
        {children}
    </th>
);

/**
 * A tick box for picking rows. `mixed` is the header's state when only some
 * rows are picked.
 */
export function RowCheck({ checked, mixed = false, onChange, label }) {
    const on = checked || mixed;

    return (
        <label className="relative flex size-8 cursor-pointer items-center justify-center" onClick={(event) => event.stopPropagation()}>
            <input
                type="checkbox"
                checked={checked}
                aria-checked={mixed ? 'mixed' : checked}
                aria-label={label}
                onChange={(event) => onChange(event.target.checked)}
                className="peer absolute inset-0 cursor-pointer opacity-0"
            />
            <span
                className={cx(
                    'flex size-[18px] items-center justify-center rounded-md border text-white peer-focus-visible:shadow-[0_0_0_2px_var(--color-ink)]',
                    on ? 'border-ink bg-ink' : 'border-black/30 bg-white',
                )}
            >
                {mixed ? <Minus size={13} strokeWidth={3} /> : checked ? <Check size={13} strokeWidth={3} /> : null}
            </span>
        </label>
    );
}

export const Td = ({ children, className }) => <td className={cx('whitespace-nowrap px-3 py-2.5 first:pl-4 last:pr-4', className)}>{children}</td>;

export function Table({ head, children }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 [&_tbody_tr:not(:last-child)_td]:border-b">
                <thead>
                    <tr>{head}</tr>
                </thead>
                <tbody>{children}</tbody>
            </table>
        </div>
    );
}

/** A quiet round tile behind an icon */
export function IconTile({ icon: Icon, size = 'size-10' }) {
    return (
        <span className={cx('flex shrink-0 items-center justify-center rounded-xl bg-wash text-subtle', size)}>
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
