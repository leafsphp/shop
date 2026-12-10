import { Link } from '../router';
import { date } from '../store';
import { Table, Td, Th } from '../ui';

/** "(+2) 2": the change in brackets, then the quantity after it */
export function Qty({ value, change }) {
    const sign = change > 0 ? `+${change}` : `${change}`;

    return (
        <span className="tabular-nums">
            {change !== 0 && <span className="text-subtle">({sign}) </span>}
            {value}
        </span>
    );
}

const orderActivities = ['order_created', 'order_fulfilled', 'order_cancelled', 'pos_sale'];

/**
 * The ledger rows, shared by the product page and the all-adjustments screen
 */
export default function InventoryLedger({ rows, activities, showProduct = false }) {
    return (
        <Table
            head={
                <>
                    <Th>Date</Th>
                    {showProduct && <Th>Product</Th>}
                    <Th>Activity</Th>
                    <Th>Created by</Th>
                    <Th className="text-right">Unavailable</Th>
                    <Th className="text-right">Committed</Th>
                    <Th className="text-right">Available</Th>
                    <Th className="text-right">On hand</Th>
                </>
            }
        >
            {rows.map((row) => (
                <tr key={row.id}>
                    <Td>{date(row.created_at, true)}</Td>
                    {showProduct && (
                        <Td>
                            <Link to={`/products/${row.product_id}`} className="font-medium hover:underline">
                                {row.product?.name ?? `Product ${row.product_id}`}
                            </Link>
                        </Td>
                    )}
                    <Td>
                        {activities[row.activity] ?? row.activity}
                        {row.reference && orderActivities.includes(row.activity) && (
                            <>
                                {' '}
                                <Link to={`/orders/${row.reference}`} className="text-subtle hover:underline">
                                    #{row.reference}
                                </Link>
                            </>
                        )}
                        {row.note && <span className="block text-xs text-subtle">{row.note}</span>}
                    </Td>
                    <Td>{row.created_by}</Td>
                    <Td className="text-right">
                        <Qty value={row.unavailable} change={row.unavailable_change} />
                    </Td>
                    <Td className="text-right">
                        <Qty value={row.committed} change={row.committed_change} />
                    </Td>
                    <Td className="text-right">
                        <Qty value={row.available} change={row.available_change} />
                    </Td>
                    <Td className="text-right">
                        <Qty value={row.on_hand} change={row.on_hand_change} />
                    </Td>
                </tr>
            ))}
        </Table>
    );
}
