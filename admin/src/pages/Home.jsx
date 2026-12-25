import { useState } from 'react';
import { ChevronRight, Inbox, Plus, Tag } from 'lucide-react';
import { Link } from '../router';
import { date, useStore } from '../store';
import { PaymentBadge } from '../status';
import { Button, Card, Empty, Loading } from '../ui';

function Stat({ label, value, note }) {
    return (
        <div className="min-w-0 text-center">
            <dt className="truncate text-[13px] text-subtle">{label}</dt>
            <dd className="mt-1 flex items-baseline justify-center gap-x-1.5 whitespace-nowrap text-[13px]">
                <span className="font-semibold tabular-nums">{value}</span>
                {note && <span className="text-subtle">{note}</span>}
            </dd>
        </div>
    );
}

/** One thing that needs doing today: a row that opens the place to do it */
function Todo({ icon: Icon, title, to }) {
    return (
        <Link to={to} className="flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 font-semibold shadow-card hover:bg-wash">
            <Icon size={16} className="shrink-0 text-subtle" />
            <span className="flex-1">{title}</span>
            <ChevronRight size={16} className="text-subtle" />
        </Link>
    );
}

const greeting = () => {
    const hour = new Date().getHours();

    return hour < 12 ? 'Good morning!' : hour < 18 ? 'Good afternoon!' : 'Good evening!';
};

/** Revenue per day, drawn as a line. Hover or tab along it to read a day. */
function SalesChart({ sales, money }) {
    const [at, setAt] = useState(null);
    const width = 700;
    const height = 220;
    const pad = 12;
    const top = Math.max(...sales.map((day) => day.total), 1);

    const points = sales.map((day, index) => ({
        ...day,
        x: pad + (index * (width - pad * 2)) / (sales.length - 1),
        y: height - pad - (day.total / top) * (height - pad * 2),
    }));

    const line = points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
    const shown = at === null ? null : points[at];

    return (
        <div className="relative">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full"
                role="img"
                aria-label="Revenue per day over the last 30 days"
                onMouseLeave={() => setAt(null)}
            >
                {[0.25, 0.5, 0.75].map((step) => (
                    <line key={step} x1={pad} x2={width - pad} y1={height * step} y2={height * step} stroke="#ececec" strokeDasharray="4 4" />
                ))}
                <path d={`${line} L${width - pad},${height - pad} L${pad},${height - pad} Z`} fill="var(--color-flame)" opacity="0.12" />
                <path d={line} fill="none" stroke="var(--color-flame)" strokeWidth="2.5" strokeLinejoin="round" />
                {shown && <circle cx={shown.x} cy={shown.y} r="5" fill="white" stroke="var(--color-flame)" strokeWidth="2.5" />}
                {points.map((point, index) => (
                    <rect
                        key={point.date}
                        x={point.x - width / sales.length / 2}
                        y="0"
                        width={width / sales.length}
                        height={height}
                        fill="transparent"
                        tabIndex={0}
                        aria-label={`${date(point.date)}: ${money(point.total)}`}
                        onMouseEnter={() => setAt(index)}
                        onFocus={() => setAt(index)}
                        onBlur={() => setAt(null)}
                        className="outline-none"
                    />
                ))}
            </svg>

            <div className="mt-1 flex justify-between text-xs text-subtle">
                <span>{date(sales[0].date)}</span>
                <span>{date(sales[sales.length - 1].date)}</span>
            </div>

            {shown && (
                <div
                    className="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg"
                    style={{ left: `${(shown.x / width) * 100}%`, top: 0 }}
                >
                    <span className="font-semibold">{money(shown.total)}</span> · {date(shown.date)}
                </div>
            )}
        </div>
    );
}

export default function Home() {
    const { meta, money, can } = useStore();

    if (!meta) {
        return (
            <div className="p-6">
                <Loading />
            </div>
        );
    }

    const { stats, recent_orders: orders, sales, to_process: waiting = [], low_stock: low = [] } = meta;
    const month = sales.reduce((sum, day) => sum + day.total, 0);

    return (
        <div className="px-4 pb-24 pt-5 sm:px-6">
            <div className="relative flex min-h-10 flex-wrap items-start justify-center gap-y-3">
                <p className="w-full text-center text-[13px] text-subtle lg:absolute lg:left-0 lg:top-0 lg:w-auto">All time · All channels</p>
                <dl className="flex flex-wrap justify-center gap-x-12 gap-y-3">
                    {can('finance.read') && <Stat label="Total sales" value={money(stats.revenue)} />}
                    {can('finance.read') && <Stat label="Last 30 days" value={money(month)} />}
                    {can('orders.read') && <Stat label="Orders" value={stats.orders} note={`${stats.open_orders} open`} />}
                    {can('orders.read') && <Stat label="Items sold" value={stats.sold} />}
                    {can('orders.read') && <Stat label="Customers" value={stats.customers} />}
                </dl>
            </div>

            <div className="mx-auto max-w-[58rem]">
                <div className="pb-24 pt-28 text-center sm:pb-28 sm:pt-32">
                    <h1 className="text-[1.75rem] font-medium leading-[1.2] tracking-tight sm:text-[2.125rem]">
                        {greeting()}
                        <br />
                        Here's what's happening with {meta.name}.
                    </h1>
                    <div className="mt-8 flex flex-wrap justify-center gap-2.5">
                        {can('orders.write') && (
                            <Button to="/orders/new" className="h-9 px-4">
                                <Plus size={15} className="-ml-1" /> Order
                            </Button>
                        )}
                        {can('products.write') && (
                            <Button tone="primary" to="/products/new" className="h-9 px-4">
                                <Plus size={15} className="-ml-1" /> Product
                            </Button>
                        )}
                    </div>
                </div>

                <div className="space-y-5">
                    {(waiting.length > 0 || low.length > 0) && (
                        <div className="grid gap-5 sm:grid-cols-2">
                            {waiting.length > 0 && (
                                <Todo
                                    icon={Inbox}
                                    title={`${waiting.length === 3 ? '3+' : waiting.length} ${waiting.length === 1 ? 'order' : 'orders'} to fulfill`}
                                    to="/orders"
                                />
                            )}
                            {low.length > 0 && (
                                <Todo
                                    icon={Tag}
                                    title={`${low.length === 3 ? '3+' : low.length} ${low.length === 1 ? 'product is' : 'products are'} low on stock`}
                                    to={low.length === 1 ? `/products/${low[0].id}` : '/products'}
                                />
                            )}
                        </div>
                    )}

                    {stats.products === 0 && (
                        <Card>
                            <Empty
                                icon={Tag}
                                title="Add your first product"
                                text="Once a product is active it shows up on the storefront API and can be ordered."
                                action={
                                    <Button tone="primary" to="/products/new">
                                        Add product
                                    </Button>
                                }
                            />
                        </Card>
                    )}

                    <div className="grid gap-5 lg:grid-cols-5">
                        {can('finance.read') && (
                            <Card title="Total sales over time" text="Last 30 days" className="lg:col-span-3">
                                <SalesChart sales={sales} money={money} />
                            </Card>
                        )}

                        <Card
                            title="Recent orders"
                            className="lg:col-span-2"
                            action={
                                <Button tone="plain" to="/orders" className="-mr-2 -mt-1">
                                    View all
                                </Button>
                            }
                            flush
                        >
                            {orders.length === 0 ? (
                                <Empty icon={Inbox} title="No orders yet" text="New orders will appear here." />
                            ) : (
                                <ul className="mt-2 divide-y border-t">
                                    {orders.map((order) => (
                                        <li key={order.id}>
                                            <Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-wash">
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate">
                                                        <span className="font-semibold">#{order.id}</span> {order.customer?.name}
                                                    </span>
                                                    <span className="block truncate text-xs text-subtle">{date(order.created_at, true)}</span>
                                                </span>
                                                <PaymentBadge order={order} />
                                                <span className="w-20 text-right tabular-nums">{money(order.total)}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    );
}
