import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { Aside, Card, Loading, Page, Status } from '../ui';

export default function Customer({ id }) {
    const { money } = useStore();
    const { data: customer, loading } = useLoad(`/customers/${id}`);

    if (loading) {
        return (
            <Page title="Customer" back="/customers" narrow>
                <Card flush>
                    <Loading />
                </Card>
            </Page>
        );
    }

    if (!customer) {
        return (
            <Page title="Customer not found" back="/customers" narrow>
                <Card>This customer does not exist.</Card>
            </Page>
        );
    }

    const place = [customer.address, customer.city, customer.country].filter(Boolean).join(', ');

    return (
        <Page title={customer.name} text={`${customer.orders.length} ${customer.orders.length === 1 ? 'order' : 'orders'}`} back="/customers" narrow>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
                <Card title="Orders" className="lg:col-span-2" flush>
                    {customer.orders.length === 0 ? (
                        <p className="p-5 text-subtle">No orders yet.</p>
                    ) : (
                        <ul className="mt-3 p-2">
                            {customer.orders.map((order) => (
                                <li key={order.id}>
                                    <Link to={`/orders/${order.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-wash">
                                        <span className="font-semibold">#{order.id}</span>
                                        <span className="text-subtle">{date(order.created_at)}</span>
                                        <span className="ml-auto">
                                            <Status value={order.status} />
                                        </span>
                                        <span className="w-24 text-right tabular-nums">{money(order.total)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                <div>
                    <Aside title="Contact">
                    <div className="space-y-1 text-subtle">
                        {customer.email && <p>{customer.email}</p>}
                        {customer.phone && <p>{customer.phone}</p>}
                        {place && <p>{place}</p>}
                        <p className="pt-2 text-[13px]">Customer since {date(customer.created_at)}</p>
                    </div>
                    </Aside>
                </div>
            </div>
        </Page>
    );
}
