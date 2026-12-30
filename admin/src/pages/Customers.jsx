import { useState } from "react";
import { Search, User } from "lucide-react";
import { navigate } from "../router";
import { useLoad, useStore } from "../store";
import { Button, Card, Empty, Loading, Page, Table, Td, Th, Toolbar } from "../ui";

export default function Customers() {
  const { money, can } = useStore();
  const { data: customers, loading } = useLoad("/customers");
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();

  const shown = (customers ?? []).filter(
    (customer) =>
      !needle ||
      `${customer.name} ${customer.email ?? ""} ${customer.phone ?? ""}`
        .toLowerCase()
        .includes(needle),
  );

  return (
    <Page
      title="Customers"
      actions={can("orders.write") && <Button to="/customers/import">Import</Button>}
    >
      <Card bare>
        {loading ? (
          <Loading />
        ) : customers.length === 0 ? (
          <Empty
            icon={User}
            title="Everything customers-related in one place"
            text="Customers are added here when they place an order, with their contact details and order history."
          />
        ) : (
          <>
            <Toolbar
              search={search}
              onSearch={setSearch}
              label="Search customers"
            />
            {shown.length === 0 ? (
              <Empty
                icon={Search}
                title="No customers found"
                text="Try changing the search term."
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
                {shown.map((customer) => (
                  <tr
                    key={customer.id}
                    tabIndex={0}
                    onClick={() => navigate(`/customers/${customer.id}`)}
                    onKeyDown={(event) =>
                      event.key === "Enter" &&
                      navigate(`/customers/${customer.id}`)
                    }
                    className="cursor-pointer hover:bg-wash focus:bg-wash focus:outline-none"
                  >
                    <Td className="font-semibold">{customer.name}</Td>
                    <Td className="text-subtle">
                      {customer.email || customer.phone}
                    </Td>
                    <Td className="text-subtle">
                      {[customer.city, customer.country]
                        .filter(Boolean)
                        .join(", ")}
                    </Td>
                    <Td>
                      {customer.orders_count}{" "}
                      {customer.orders_count === 1 ? "order" : "orders"}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {money(customer.spent)}
                    </Td>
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
