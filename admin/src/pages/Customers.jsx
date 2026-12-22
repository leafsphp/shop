import { Users } from 'lucide-react';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Card, Empty, Loading, Page, Table, Td, Th } from '../ui';

export default function Customers() {
    const { money } = useStore();
    const { data: customers, loading } = useLoad('/customers');

    return (
        <Page title="Customers">
            <Card flush>
                {loading ? (
                    <Loading />
                ) : customers.length === 0 ? (
                    <Empty
                        icon={Users}
                        title="Everything customers-related in one place"
                        text="Customers are added here when they place an order, with their contact details and order history."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Customer name</Th>
                                <Th>Contact</Th>
                                <Th>Location</Th>
                                <Th>Orders</Th>
                                <Th className="text-right">Amount spent</Th>
                            </>
                        }
                    >
                        {customers.map((customer) => (
                            <tr
                                key={customer.id}
                                tabIndex={0}
                                onClick={() => navigate(`/customers/${customer.id}`)}
                                onKeyDown={(event) => event.key === 'Enter' && navigate(`/customers/${customer.id}`)}
                                className="cursor-pointer hover:bg-wash focus:bg-wash focus:outline-none"
                            >
                                <Td className="font-semibold">{customer.name}</Td>
                                <Td className="text-subtle">{customer.email || customer.phone}</Td>
                                <Td className="text-subtle">{[customer.city, customer.country].filter(Boolean).join(', ')}</Td>
                                <Td>
                                    {customer.orders_count} {customer.orders_count === 1 ? 'order' : 'orders'}
                                </Td>
                                <Td className="text-right tabular-nums">{money(customer.spent)}</Td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>
        </Page>
    );
}
