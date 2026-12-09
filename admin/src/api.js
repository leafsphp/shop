const root = document.getElementById('counter-admin');

export const base = root?.dataset.base ?? '/counter';
const csrf = root?.dataset.csrf ?? '';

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

export const api = {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    delete: (path) => request('DELETE', path),
};
