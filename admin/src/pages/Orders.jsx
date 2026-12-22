import { useMemo, useState } from 'react';
import { Search, ShoppingBag } from 'lucide-react';
import { navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import { FulfillmentBadge, PaymentBadge, channel, deliveryMethod, fulfillment, isOpen } from '../status';
import { Button, Card, Empty, Input, Loading, Page, Table, Tabs, Td, Th } from '../ui';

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

    return (
        <Page
            title="Orders"
            actions={
                can('orders.write') && (
                    <Button tone="primary" to="/orders/new">
                        Create order
                    </Button>
                )
            }
        >
            <Card flush>
                {loading ? (
                    <Loading />
                ) : orders.length === 0 ? (
                    <Empty
                        icon={ShoppingBag}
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
                        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
                            <Tabs value={view} onChange={setView} options={Object.entries(views).map(([value, { label }]) => ({ value, label }))} />
                            <div className="relative w-full sm:w-64">
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
                                <Input
                                    type="search"
                                    aria-label="Search orders"
                                    placeholder="Search orders"
                                    className="h-7 pl-8"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                            </div>
                        </div>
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
