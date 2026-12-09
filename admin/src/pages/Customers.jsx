import { Users } from 'lucide-react';
import { navigate } from '../router';
import { useLoad, useStore } from '../store';
import { Avatar, Card, Empty, Loading, Page, Table, Td, Th } from '../ui';

export default function Customers() {
    const { money } = useStore();
    const { data: customers, loading } = useLoad('/customers');

    return (
        <Page title="Customers" text="Everyone who has ordered from your store.">
            <Card flush>
                {loading ? (
                    <Loading />
                ) : customers.length === 0 ? (
                    <Empty
                        icon={Users}
                        title="No customers yet"
                        text="Everyone who places an order is saved here with their order history."
                    />
                ) : (
                    <Table
                        head={
                            <>
                                <Th>Customer</Th>
                                <Th>Contact</Th>
                                <Th className="text-right">Orders</Th>
                                <Th className="text-right">Spent</Th>
                            </>
                        }
                    >
                        {customers.map((customer) => (
                            <tr
                                key={customer.id}
                                tabIndex={0}
                                onClick={() => navigate(`/customers/${customer.id}`)}
                                onKeyDown={(event) => event.key === 'Enter' && navigate(`/customers/${customer.id}`)}
                                className="cursor-pointer hover:bg-hover focus:bg-hover focus:outline-none"
                            >
                                <Td>
                                    <span className="flex items-center gap-3 font-semibold">
                                        <Avatar name={customer.name} />
                                        {customer.name}
                                    </span>
                                </Td>
                                <Td className="text-subtle">{customer.email || customer.phone}</Td>
                                <Td className="text-right tabular-nums">{customer.orders_count}</Td>
                                <Td className="text-right tabular-nums">{money(customer.spent)}</Td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>
        </Page>
    );
}
