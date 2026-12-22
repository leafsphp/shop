import { Badge } from './ui';

// Shopify shows two things about every order: whether it is paid and
// whether the customer has it. Both are read from the order here, so every
// screen says the same thing.

export const channel = (order) =>
    ({ admin: 'Draft order', pos: 'Point of sale', payment_link: 'Payment link' })[order.source] ?? 'Online store';

export const payment = (order) =>
    ({
        pending: { label: 'Payment pending', tone: 'warning', progress: 'incomplete' },
        paid: { label: 'Paid', tone: 'default', progress: 'complete' },
        completed: { label: 'Paid', tone: 'default', progress: 'complete' },
        cancelled: { label: 'Voided', tone: 'default' },
        failed: { label: 'Payment failed', tone: 'critical' },
    })[order.status] ?? { label: order.status, tone: 'default' };

export const fulfillment = (order) => {
    if (order.status === 'cancelled' || order.status === 'failed') {
        return { label: 'Canceled', tone: 'default' };
    }

    if (order.status === 'completed' || order.delivery_status === 'delivered') {
        return { label: 'Fulfilled', tone: 'default', progress: 'complete' };
    }

    return (
        {
            preparing: { label: 'In progress', tone: 'info', progress: 'partial' },
            out_for_delivery: { label: 'Out for delivery', tone: 'info', progress: 'partial' },
            ready_for_pickup: { label: 'Ready for pickup', tone: 'info', progress: 'partial' },
            failed: { label: 'Delivery failed', tone: 'critical' },
        }[order.delivery_status] ?? { label: 'Unfulfilled', tone: 'attention', progress: 'incomplete' }
    );
};

export const deliveryMethod = (order) => {
    if (order.fulfilment === 'pickup') {
        return 'Pickup in store';
    }

    if (order.fulfilment === 'delivery') {
        return order.delivery_zone ? `Local delivery, ${order.delivery_zone}` : 'Local delivery';
    }

    return order.source === 'pos' ? 'Point of sale' : '';
};

export const isOpen = (order) => ['pending', 'paid'].includes(order.status);

export const PaymentBadge = ({ order }) => {
    const { label, ...look } = payment(order);

    return <Badge {...look}>{label}</Badge>;
};

export const FulfillmentBadge = ({ order }) => {
    const { label, ...look } = fulfillment(order);

    return <Badge {...look}>{label}</Badge>;
};
