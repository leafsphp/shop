import { History, ShieldCheck } from 'lucide-react';
import { Link } from '../router';
import { useStore } from '../store';
import { Card, Page } from '../ui';

const links = [
    { to: '/settings/inventory', label: 'Inventory adjustments', text: 'Every change to your stock, with who made it and why.', icon: History, needs: ['products.read', 'inventory.adjust'] },
    { to: '/team', label: 'Team', text: 'Staff, roles and what each role can do.', icon: ShieldCheck, needs: ['staff.manage'] },
];

export default function Settings() {
    const { can } = useStore();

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
        </Page>
    );
}
