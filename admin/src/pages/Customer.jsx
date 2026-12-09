import { Link } from '../router';
import { date, useLoad, useStore } from '../store';
import { Card, Loading, Page, Status } from '../ui';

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
        <Page title={customer.name} back="/customers" narrow>
            <div className="grid gap-4 lg:grid-cols-3">
                <Card title="Orders" className="lg:col-span-2" flush>
                    {customer.orders.length === 0 ? (
                        <p className="p-4 text-subtle">No orders yet.</p>
                    ) : (
                        <ul className="mt-3 divide-y border-t">
                            {customer.orders.map((order) => (
                                <li key={order.id}>
                                    <Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-hover">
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

                <Card title="Contact">
                    <div className="mt-2 space-y-1 text-subtle">
                        {customer.email && <p>{customer.email}</p>}
                        {customer.phone && <p>{customer.phone}</p>}
                        {place && <p>{place}</p>}
                        <p className="pt-2 text-xs">Customer since {date(customer.created_at)}</p>
                    </div>
                </Card>
            </div>
        </Page>
    );
}
