import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { navigate } from '../router';
import { date, useLoad, useStore } from '../store';
import { Button, Card, Empty, Loading, Page, Status, Table, Tabs, Td, Th } from '../ui';

const filters = ['all', 'pending', 'paid', 'completed', 'cancelled'];

export default function Orders() {
    const { money, can } = useStore();
    const { data: orders, loading } = useLoad('/orders');
    const [status, setStatus] = useState('all');

    const shown = (orders ?? []).filter((order) => status === 'all' || order.status === status);

    return (
        <Page
            title="Orders"
            text="Manage and track your store's orders."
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
                        text="Orders come in from your storefront. You can also create one by hand for a sale made in person or over the phone."
                        action={
                            <Button tone="accent" to="/orders/new">
                                Create order
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <div className="p-4">
                            <Tabs
                                value={status}
                                onChange={setStatus}
                                options={filters.map((value) => ({
                                    value,
                                    label: value[0].toUpperCase() + value.slice(1),
                                }))}
                            />
                        </div>
                        {shown.length === 0 ? (
                            <Empty title={`No ${status} orders`} />
                        ) : (
                            <Table
                                head={
                                    <>
                                        <Th>Order</Th>
                                        <Th>Date</Th>
                                        <Th>Customer</Th>
                                        <Th>Status</Th>
                                        <Th>Items</Th>
                                        <Th>Source</Th>
                                        <Th className="text-right">Total</Th>
                                    </>
                                }
                            >
                                {shown.map((order) => (
                                    <tr
                                        key={order.id}
                                        tabIndex={0}
                                        onClick={() => navigate(`/orders/${order.id}`)}
                                        onKeyDown={(event) => event.key === 'Enter' && navigate(`/orders/${order.id}`)}
                                        className="cursor-pointer hover:bg-hover focus:bg-hover focus:outline-none"
                                    >
                                        <Td className="font-semibold">#{order.id}</Td>
                                        <Td className="text-subtle">{date(order.created_at, true)}</Td>
                                        <Td className="font-medium">{order.customer?.name}</Td>
                                        <Td>
                                            <Status value={order.status} />
                                        </Td>
                                        <Td className="text-subtle">
                                            {order.items_count} {order.items_count === 1 ? 'item' : 'items'}
                                        </Td>
                                        <Td className="text-subtle">{{ admin: 'Created by hand', pos: 'Point of sale', payment_link: 'Payment link' }[order.source] ?? 'Storefront'}</Td>
                                        <Td className="text-right tabular-nums">{money(order.total)}</Td>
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
