import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

const StoreContext = createContext(null);

export const useStore = () => useContext(StoreContext);

export function StoreProvider({ children }) {
    const [meta, setMeta] = useState(null);
    const [notice, setNotice] = useState(null);
    // a form with unsaved changes takes over the top bar: Discard and Save
    const [saveBar, setSaveBar] = useState(null);

    const refresh = useCallback(() => api.get('/meta').then(setMeta), []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const notify = useCallback((message, tone = 'default') => {
        setNotice({ message, tone, id: Date.now() });
    }, []);

    useEffect(() => {
        if (!notice) {
            return;
        }

        const timer = setTimeout(() => setNotice(null), 3500);

        return () => clearTimeout(timer);
    }, [notice]);

    // what the signed-in person's role allows; before the first load, show everything
    const can = useCallback((...permissions) => !meta?.can || permissions.some((permission) => meta.can.includes(permission)), [meta?.can]);

    const money = useCallback(
        (amount) =>
            new Intl.NumberFormat(undefined, {
                style: 'currency',
                currency: meta?.currency ?? 'USD',
            }).format(Number(amount ?? 0)),
        [meta?.currency],
    );

    return (
        <StoreContext.Provider value={{ meta, refresh, notify, money, can, saveBar, setSaveBar }}>
            {children}

            {notice && (
                <div
                    role="status"
                    className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-lg px-4 py-2.5 text-[13px] font-medium text-white shadow-lg ${
                        notice.tone === 'error' ? 'bg-[#8e1f0b]' : 'bg-[#1a1a1a]'
                    }`}
                >
                    {notice.message}
                </div>
            )}
        </StoreContext.Provider>
    );
}

/**
 * Load something from the API, with a way to load it again
 */
export function useLoad(path) {
    const [state, setState] = useState({ data: null, error: null, loading: true });

    const load = useCallback(() => {
        setState((previous) => ({ ...previous, loading: true }));

        return api
            .get(path)
            .then((data) => setState({ data, error: null, loading: false }))
            .catch((error) => setState({ data: null, error, loading: false }));
    }, [path]);

    useEffect(() => {
        load();
    }, [load]);

    return { ...state, reload: load, setData: (data) => setState({ data, error: null, loading: false }) };
}

export const date = (value, withTime = false) =>
    value
        ? new Date(value).toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
          })
        : '';
