import { Package, ShoppingBag } from 'lucide-react';
import { Link } from '../router';
import { date, useStore } from '../store';
import { Button, Card, Empty, Loading, Page, Status, Table, Td, Th } from '../ui';

function Stat({ label, value }) {
    return (
        <div className="px-4 py-3">
            <p className="text-xs font-medium text-subtle">{label}</p>
            <p className="mt-1 text-lg font-bold tracking-tight">{value}</p>
        </div>
    );
}

export default function Home() {
    const { meta, money } = useStore();

    if (!meta) {
        return (
            <Page title="Home">
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    const { stats, recent_orders: orders } = meta;

    return (
        <Page title="Home">
            <div className="space-y-4">
                <Card flush>
                    <div className="grid grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0">
                        <Stat label="Revenue" value={money(stats.revenue)} />
                        <Stat label="Orders" value={stats.orders} />
                        <Stat label="Open orders" value={stats.open_orders} />
                        <Stat label="Customers" value={stats.customers} />
                    </div>
                </Card>

                {stats.products === 0 && (
                    <Card>
                        <Empty
                            icon={Package}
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

                <Card title="Recent orders" action={<Button tone="plain" to="/orders">View all</Button>} flush>
                    <div className="pt-3">
                        {orders.length === 0 ? (
                            <Empty icon={ShoppingBag} title="No orders yet" text="New orders will appear here." />
                        ) : (
                            <Table
                                head={
                                    <>
                                        <Th>Order</Th>
                                        <Th>Customer</Th>
                                        <Th>Date</Th>
                                        <Th>Status</Th>
                                        <Th className="text-right">Total</Th>
                                    </>
                                }
                            >
                                {orders.map((order) => (
                                    <tr key={order.id} className="hover:bg-hover">
                                        <Td>
                                            <Link to={`/orders/${order.id}`} className="font-semibold hover:underline">
                                                #{order.id}
                                            </Link>
                                        </Td>
                                        <Td>{order.customer?.name}</Td>
                                        <Td className="text-subtle">{date(order.created_at)}</Td>
                                        <Td>
                                            <Status value={order.status} />
                                        </Td>
                                        <Td className="text-right tabular-nums">{money(order.total)}</Td>
                                    </tr>
                                ))}
                            </Table>
                        )}
                    </div>
                </Card>
            </div>
        </Page>
    );
}
