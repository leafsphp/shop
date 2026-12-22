const root = document.getElementById('shop-admin');

export const base = root?.dataset.base ?? '/shop';
const csrf = root?.dataset.csrf ?? '';
const token = root?.dataset.token ?? '';

export class ApiError extends Error {
    constructor(status, payload) {
        super(payload?.error ?? 'Something went wrong');
        this.status = status;
        this.errors = payload?.errors ?? {};
    }
}

async function request(method, path, body) {
    const headers = { Accept: 'application/json' };
    const isForm = body instanceof FormData;

    if (csrf) {
        headers['X-CSRF-TOKEN'] = csrf;
    }

    if (body && !isForm) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${base}/api${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });

    // signed out: let the server send us to the login page
    if (response.status === 401) {
        window.location.reload();
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
        throw new ApiError(response.status, payload);
    }

    return payload;
}

/** Sign out of a standalone store, then go to its sign-in page */
export async function signOut() {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };

    if (csrf) {
        headers['X-CSRF-TOKEN'] = csrf;
    }

    const response = await fetch(`${base}/logout`, {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({ _token: token }),
    });

    const result = await response.json().catch(() => null);

    window.location.assign(result?.to ?? `${base}/login`);
}

export const api = {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    delete: (path) => request('DELETE', path),
};
