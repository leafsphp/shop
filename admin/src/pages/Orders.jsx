import { useMemo, useState } from 'react';
import { Inbox, Plus, Printer, Search } from 'lucide-react';
import { base } from '../api';
import { navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import { FulfillmentBadge, PaymentBadge, channel, deliveryMethod, fulfillment, isOpen } from '../status';
import { Button, Card, Empty, Loading, Page, Stats, Table, Td, Th, Toolbar } from '../ui';

// the same views Shopify puts above its orders list
const views = {
    all: { label: 'All', test: () => true },
    unfulfilled: { label: 'Unfulfilled', test: (order) => isOpen(order) && fulfillment(order).label !== 'Fulfilled' },
    unpaid: { label: 'Unpaid', test: (order) => order.status === 'pending' },
    open: { label: 'Open', test: isOpen },
    closed: { label: 'Closed', test: (order) => !isOpen(order) },
};

export default function Orders() {
    const { money, can } = useStore();
    const { data: orders, loading } = useLoad('/orders');
    const [view, setView] = useState('all');
    const [search, setSearch] = useState('');

    const shown = useMemo(() => {
        const needle = search.trim().toLowerCase().replace(/^#/, '');

        return (orders ?? []).filter(
            (order) => views[view].test(order) && (!needle || `${order.id} ${order.customer?.name ?? ''}`.toLowerCase().includes(needle)),
        );
    }, [orders, view, search]);

    const today = useMemo(() => {
        const day = new Date().toDateString();
        const placed = (orders ?? []).filter((order) => new Date(order.created_at.replace(' ', 'T')).toDateString() === day);

        return [
            { label: 'Orders', value: placed.length },
            { label: 'Items ordered', value: placed.reduce((sum, order) => sum + (order.items_count ?? 0), 0) },
            { label: 'Orders to fulfill', value: (orders ?? []).filter(views.unfulfilled.test).length },
            { label: 'Awaiting payment', value: (orders ?? []).filter(views.unpaid.test).length },
        ];
    }, [orders]);

    // the orders on screen that still need packing, capped at what one print run holds
    const toPrint = shown.filter(views.unfulfilled.test).map((order) => order.id).slice(0, 100);

    return (
        <Page
            title="Orders"
            actions={
                <>
                    {toPrint.length > 0 && (
                        <Button onClick={() => window.open(`${base}/orders/print?ids=${toPrint.join(',')}&print=1`, '_blank', 'noreferrer')}>
                            <Printer size={14} /> Print {toPrint.length} to fulfill
                        </Button>
                    )}
                    {can('orders.write') && (
                        <Button tone="primary" to="/orders/new">
                            <Plus size={15} className="-ml-1" /> Order
                        </Button>
                    )}
                </>
            }
        >
            <Card bare>
                {loading ? (
                    <Loading />
                ) : orders.length === 0 ? (
                    <Empty
                        icon={Inbox}
                        title="Your orders will show here"
                        text="This is where you'll fulfill orders, collect payments and track order progress."
                        action={
                            can('orders.write') && (
                                <Button tone="primary" to="/orders/new">
                                    Create order
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Stats period="Today" items={today} />
                        <Toolbar
                            views={Object.entries(views).map(([value, { label }]) => ({ value, label }))}
                            view={view}
                            onView={setView}
                            search={search}
                            onSearch={setSearch}
                        />
                        {shown.length === 0 ? (
                            <Empty icon={Search} title="No orders found" text="Try changing the filters or search term." />
                        ) : (
                            <Table
                                head={
                                    <>
                                        <Th>Order</Th>
                                        <Th>Date</Th>
                                        <Th>Customer</Th>
                                        <Th>Channel</Th>
                                        <Th className="text-right">Total</Th>
                                        <Th>Payment status</Th>
                                        <Th>Fulfillment status</Th>
                                        <Th>Items</Th>
                                        <Th>Delivery method</Th>
                                    </>
                                }
                            >
                                {shown.map((order) => (
                                    <tr
                                        key={order.id}
                                        tabIndex={0}
                                        onClick={() => navigate(`/orders/${order.id}`)}
                                        onKeyDown={(event) => event.key === 'Enter' && navigate(`/orders/${order.id}`)}
                                        className={`cursor-pointer hover:bg-wash focus:bg-wash focus:outline-none ${isOpen(order) ? '' : 'text-subtle'}`}
                                    >
                                        <Td className="font-semibold text-ink">#{order.id}</Td>
                                        <Td>{date(order.created_at, true)}</Td>
                                        <Td>{order.customer?.name ?? 'No customer'}</Td>
                                        <Td>{channel(order)}</Td>
                                        <Td className="text-right tabular-nums">{money(order.total)}</Td>
                                        <Td>
                                            <PaymentBadge order={order} />
                                        </Td>
                                        <Td>
                                            <FulfillmentBadge order={order} />
                                        </Td>
                                        <Td>
                                            {order.items_count} {order.items_count === 1 ? 'item' : 'items'}
                                        </Td>
                                        <Td>{deliveryMethod(order)}</Td>
                                    </tr>
                                ))}
                            </Table>
                        )}
                    </>
                )}
            </Card>
        </Page>
    );
}
