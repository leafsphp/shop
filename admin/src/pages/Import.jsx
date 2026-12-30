import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { api } from '../api';
import { useStore } from '../store';
import { Button, Card, Page } from '../ui';

const kinds = {
    products: {
        path: '/import/shopify',
        text: 'In Shopify, open Products, choose Export, and download the CSV. Upload it here.',
        noun: 'products',
        matched: 'matched by SKU or name',
    },
    customers: {
        path: '/import/shopify/customers',
        text: 'In Shopify, open Customers, choose Export, and download the CSV. Upload it here.',
        noun: 'customers',
        matched: 'matched by email or phone number',
    },
};

export function CustomerImport() {
    return <Import kind="customers" />;
}

export default function Import({ kind = 'products' }) {
    const { path, text, noun, matched } = kinds[kind];
    const { notify, refresh } = useStore();
    const [file, setFile] = useState(null);
    const [report, setReport] = useState(null);
    const [busy, setBusy] = useState(false);
    const picker = useRef(null);

    const run = async (dryRun) => {
        setBusy(true);

        try {
            const body = new FormData();

            body.append('file', file);
            body.append('dry_run', dryRun ? '1' : '0');

            const result = await api.post(path, body);

            setReport({ ...result, dryRun });

            if (!dryRun) {
                notify(`Imported ${result.created + result.updated} ${noun}`);
                refresh();
            }
        } catch (error) {
            setReport(null);
            notify(Object.values(error.errors ?? {})[0] ?? error.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Page
            title={`Import ${noun} from Shopify`}
            text={text}
            back={kind === 'customers' ? '/customers' : '/products'}
        >
            <Card>
                <input
                    ref={picker}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(event) => {
                        setFile(event.target.files[0] ?? null);
                        setReport(null);
                    }}
                />
                <div className="flex flex-wrap items-center gap-3">
                    <Button onClick={() => picker.current?.click()}>
                        <Upload size={14} /> {file ? 'Choose another file' : 'Choose CSV file'}
                    </Button>
                    {file && <span className="text-subtle">{file.name}</span>}
                </div>

                {file && (
                    <div className="mt-5 flex gap-2">
                        <Button onClick={() => run(true)} disabled={busy}>
                            Preview
                        </Button>
                        <Button tone="primary" onClick={() => run(false)} disabled={busy}>
                            {busy ? 'Working' : 'Import'}
                        </Button>
                    </div>
                )}
            </Card>

            {report && (
                <Card title={report.dryRun ? 'Preview, nothing saved yet' : 'Import finished'} className="mt-4">
                    <ul className="space-y-1">
                        <li>
                            {report.created} new {noun}
                        </li>
                        <li>
                            {report.updated} existing {noun} updated ({matched})
                        </li>
                        {report.skipped > 0 && <li>{report.skipped} rows skipped</li>}
                        {report.drafts > 0 && <li>{report.drafts} draft or archived products came in as archived</li>}
                        {report.skipped_variants > 0 && (
                            <li>
                                {report.skipped_variants} extra variants were skipped. Shoply has no variants yet, so only the first
                                variant of each product was imported.
                            </li>
                        )}
                    </ul>
                    {report.errors.length > 0 && (
                        <ul className="mt-4 space-y-1 text-[#8e1f0b]">
                            {report.errors.map((message) => (
                                <li key={message}>{message}</li>
                            ))}
                        </ul>
                    )}
                </Card>
            )}
        </Page>
    );
}
