import { History, Mail, MapPin, MessageSquare, ShieldCheck } from 'lucide-react';
import { Link } from '../router';
import { useStore } from '../store';
import { Card, Page } from '../ui';

const links = [
    { to: '/settings/inventory', label: 'Inventory adjustments', text: 'Every change to your stock, with who made it and why.', icon: History, needs: ['products.read', 'inventory.adjust'] },
    { to: '/settings/delivery', label: 'Delivery areas', text: 'Where you deliver and what each area costs.', icon: MapPin, needs: ['settings'] },
    { to: '/team', label: 'Team', text: 'Staff, roles and what each role can do.', icon: ShieldCheck, needs: ['staff.manage'] },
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
                                <Link to={to} className="flex items-center gap-3 p-4 hover:bg-neutral-50">
                                    <Icon className="size-5 text-subtle" />
                                    <span>
                                        <span className="block font-medium">{label}</span>
                                        <span className="block text-subtle">{text}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                </ul>
            </Card>

            <Card title="Messages to customers" text="Sent when an order is paid, on every delivery update and when an order is cancelled." className="mt-4">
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
