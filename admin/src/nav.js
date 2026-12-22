import { House, Inbox, ScanLine, Settings, Tag, User } from 'lucide-react';

// The navigation follows Shopify's admin: the main sections, each with its
// own sub-pages, then sales channels, with Settings at the bottom.
export const links = [
    { to: '/', label: 'Home', icon: House },
    {
        to: '/orders',
        label: 'Orders',
        icon: Inbox,
        count: 'open_orders',
        needs: ['orders.read'],
        children: [
            { to: '/invoices', label: 'Invoices', needs: ['finance.read'] },
            { to: '/payment-links', label: 'Payment links', needs: ['orders.read'] },
        ],
    },
    {
        to: '/products',
        label: 'Products',
        icon: Tag,
        needs: ['products.read'],
        children: [{ to: '/inventory', label: 'Inventory', needs: ['products.read', 'inventory.adjust'] }],
    },
    { to: '/customers', label: 'Customers', icon: User, needs: ['orders.read'] },
];

export const channels = [{ to: '/pos', label: 'Point of sale', icon: ScanLine, needs: ['pos.sell'] }];

export const settings = { to: '/settings', label: 'Settings', icon: Settings };

const icons = {
    '': House,
    orders: Inbox,
    invoices: Inbox,
    'payment-links': Inbox,
    products: Tag,
    inventory: Tag,
    import: Tag,
    customers: User,
    pos: ScanLine,
    settings: Settings,
    team: Settings,
};

/** The icon a page carries beside its title: the one its section has in the menu */
export const sectionIcon = (path) => icons[path.split('?')[0].split('/')[1] ?? ''] ?? null;

const names = {
    '/': 'Home',
    '/orders': 'Orders',
    '/invoices': 'Invoices',
    '/payment-links': 'Payment links',
    '/products': 'Products',
    '/inventory': 'Inventory',
    '/customers': 'Customers',
    '/settings': 'Settings',
};

/** What to call the page a back arrow returns to */
export const sectionName = (path) => names[path] ?? null;
