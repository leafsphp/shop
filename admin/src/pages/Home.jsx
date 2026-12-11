import { useState } from 'react';
import { Package, ShoppingBag, ShoppingCart, Users, Wallet } from 'lucide-react';
import { Link } from '../router';
import { date, useStore } from '../store';
import { Avatar, Button, Card, Empty, IconTile, Loading, Page } from '../ui';

function Stat({ label, value, note, icon }) {
    return (
        <div className="p-5">
            <div className="flex items-center justify-between gap-3">
                <p className="font-medium text-subtle">{label}</p>
                <IconTile icon={icon} size="size-8" />
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
            <p className="mt-1 text-subtle">{note}</p>
        </div>
    );
}

/** One thing that needs doing today, with the button that does it */
function Todo({ title, name, note, to, action }) {
    return (
        <Card>
            <h2 className="font-semibold">{title}</h2>
            <div className="mt-3 flex items-center gap-3">
                <Avatar name={name} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{name}</span>
                    <span className="block text-subtle">{note}</span>
                </span>
                <Button to={to}>{action}</Button>
            </div>
        </Card>
    );
}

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
            <Page>
                <Loading />
            </Page>
        );
    }

    const { stats, recent_orders: orders, sales, to_process: waiting = [], low_stock: low = [] } = meta;
    const month = sales.reduce((sum, day) => sum + day.total, 0);

    return (
        <Page
            title={`Hello, ${meta.name}`}
            text="Here is what is happening in your store."
            actions={
                <>
                    <Button to="/orders/new">Create order</Button>
                    <Button tone="primary" to="/products/new">
                        Add product
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                {(waiting.length > 0 || low.length > 0) && (
                    <div className="grid gap-4 md:grid-cols-2">
                        {waiting.length > 0 && (
                            <Todo
                                title={`${waiting.length} ${waiting.length === 1 ? 'order' : 'orders'} to process`}
                                name={waiting[0].customer?.name}
                                note={`${money(waiting[0].total)} · ${date(waiting[0].created_at)}`}
                                to={`/orders/${waiting[0].id}`}
                                action="View order"
                            />
                        )}
                        {low.length > 0 && (
                            <Todo
                                title={`${low.length} ${low.length === 1 ? 'product needs' : 'products need'} restocking`}
                                name={low[0].name}
                                note={low[0].stock > 0 ? `${low[0].stock} left` : 'Out of stock'}
                                to={`/products/${low[0].id}`}
                                action="Restock"
                            />
                        )}
                    </div>
                )}

                <Card flush>
                    <div className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 [&>*:nth-child(n+3)]:max-lg:border-t">
                        {can('finance.read') && <Stat label="Total sales" value={money(stats.revenue)} note={`${money(month)} in the last 30 days`} icon={Wallet} />}
                        <Stat label="Products sold" value={stats.sold} note={`${stats.orders} orders in all`} icon={ShoppingCart} />
                        <Stat label="Active products" value={stats.products} note="On your storefront" icon={Package} />
                        <Stat label="Customers" value={stats.customers} note={`${stats.open_orders} open orders`} icon={Users} />
                    </div>
                </Card>

                {stats.products === 0 && (
                    <Card>
                        <Empty
                            icon={Package}
                            title="Add your first product"
                            text="Once a product is active it shows up on the storefront API and can be ordered."
                            action={
                                <Button tone="accent" to="/products/new">
                                    Add product
                                </Button>
                            }
                        />
                    </Card>
                )}

                <div className="grid gap-4 lg:grid-cols-5">
                    {can('finance.read') && (
                        <Card title="Revenue over time" text="Paid and completed orders, last 30 days" className="lg:col-span-3">
                            <SalesChart sales={sales} money={money} />
                        </Card>
                    )}

                    <Card
                        title="Recent orders"
                        text={orders.length ? `Latest ${orders.length} from your store` : undefined}
                        className="lg:col-span-2"
                        action={
                            <Button tone="plain" to="/orders" className="-mr-2 -mt-1">
                                View all
                            </Button>
                        }
                        flush
                    >
                        {orders.length === 0 ? (
                            <Empty icon={ShoppingBag} title="No orders yet" text="New orders will appear here." />
                        ) : (
                            <ul className="p-2 pt-3">
                                {orders.map((order) => (
                                    <li key={order.id}>
                                        <Link to={`/orders/${order.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-wash">
                                            <Avatar name={order.customer?.name} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate font-medium">{order.customer?.name}</span>
                                                <span className="block text-[13px] text-subtle">
                                                    #{order.id} · {date(order.created_at)}
                                                </span>
                                            </span>
                                            <span
                                                className={`font-semibold tabular-nums ${
                                                    ['paid', 'completed'].includes(order.status) ? 'text-emerald-600' : 'text-subtle'
                                                }`}
                                            >
                                                {['paid', 'completed'].includes(order.status) ? '+' : ''}
                                                {money(order.total)}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
            </div>
        </Page>
    );
}
