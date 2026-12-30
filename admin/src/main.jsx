import { createRoot } from 'react-dom/client';
import './admin.css';
import Settings from './pages/Settings';
import InventoryAdjustments from './pages/Inventory';
import { match, usePath } from './router';
import { StoreProvider } from './store';
import Shell from './Shell';
import Home from './pages/Home';
import Products from './pages/Products';
import ProductForm from './pages/ProductForm';
import Orders from './pages/Orders';
import Order from './pages/Order';
import NewOrder from './pages/NewOrder';
import Customers from './pages/Customers';
import Customer from './pages/Customer';
import PaymentLinks from './pages/PaymentLinks';
import Pos from './pages/Pos';
import Invoices from './pages/Invoices';
import Import, { CustomerImport } from './pages/Import';
import Team from './pages/Team';
import Delivery from './pages/Delivery';
import { Empty, Page, Button } from './ui';

const routes = [
    ['/', Home],
    ['/products', Products],
    ['/payment-links', PaymentLinks],
    ['/pos', Pos],
    ['/invoices', Invoices],
    ['/import', Import],
    ['/customers/import', CustomerImport],
    ['/team', Team],
    ['/settings', Settings],
    ['/settings/inventory', InventoryAdjustments],
    ['/inventory', InventoryAdjustments],
    ['/settings/team', Team],
    ['/settings/delivery', Delivery],
    ['/products/new', ProductForm],
    ['/products/:id', ProductForm],
    ['/orders', Orders],
    ['/orders/new', NewOrder],
    ['/orders/:id', Order],
    ['/customers', Customers],
    ['/customers/:id', Customer],
];

function Screen() {
    const path = usePath();

    for (const [pattern, Component] of routes) {
        const params = match(pattern, path);

        if (params) {
            // a new key per path so forms never carry state between records
            return <Component key={path} {...params} />;
        }
    }

    return (
        <Page title="Page not found">
            <Empty title="There is nothing here" action={<Button to="/">Back to home</Button>} />
        </Page>
    );
}

createRoot(document.getElementById('shop-admin')).render(
    <StoreProvider>
        <Shell>
            <Screen />
        </Shell>
    </StoreProvider>,
);
