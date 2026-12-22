import { History, Mail, MapPin, MessageSquare, ShieldCheck } from 'lucide-react';
import { Link } from '../router';
import { useStore } from '../store';
import { Card, Page } from '../ui';

const links = [
    { to: '/settings/team', label: 'Users and permissions', text: 'Manage what your staff can see or do in your store.', icon: ShieldCheck, needs: ['staff.manage'] },
    { to: '/settings/delivery', label: 'Shipping and delivery', text: 'Choose where you deliver and how much you charge for it.', icon: MapPin, needs: ['settings'] },
    { to: '/inventory', label: 'Inventory history', text: 'Every change to your stock, with who made it and why.', icon: History, needs: ['products.read', 'inventory.adjust'] },
];

export default function Settings() {
    const { can, meta } = useStore();
    const channels = meta?.channels ?? {};

    return (
        <Page title="Settings" narrow>
            <Card flush>
                <ul className="divide-y">
                    {links
                        .filter((link) => can(...link.needs))
                        .map(({ to, label, text, icon: Icon }) => (
                            <li key={to}>
                                <Link to={to} className="flex items-center gap-3 p-4 hover:bg-wash">
                                    <Icon className="size-5 text-subtle" />
                                    <span>
                                        <span className="block font-semibold">{label}</span>
                                        <span className="block text-subtle">{text}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                </ul>
            </Card>

            <Card title="Customer notifications" text="Sent when an order is paid, on every delivery update and when an order is cancelled." className="mt-4">
                <ul className="space-y-3">
                    <li className="flex gap-3">
                        <Mail className="mt-0.5 size-5 shrink-0 text-subtle" />
                        <span>
                            <span className="block font-medium">Email is {channels.email ? (channels.order_emails ? 'on' : 'set up, with order emails turned off') : 'not set up'}</span>
                            <span className="block text-subtle">
                                {channels.email
                                    ? 'Customers with an email address get one for each order event.'
                                    : 'Your developer installs Leaf Mail, and order emails start on their own.'}
                            </span>
                        </span>
                    </li>
                    <li className="flex gap-3">
                        <MessageSquare className="mt-0.5 size-5 shrink-0 text-subtle" />
                        <span>
                            <span className="block font-medium">SMS is {channels.sms ? 'on' : 'not set up'}</span>
                            <span className="block text-subtle">
                                {channels.sms
                                    ? 'Customers with a phone number get a text for each order event.'
                                    : 'Your developer adds an SMS provider in config/shop.php, and texts start on their own.'}
                            </span>
                        </span>
                    </li>
                </ul>
            </Card>
        </Page>
    );
}
