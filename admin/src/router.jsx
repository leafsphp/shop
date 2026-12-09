import { useEffect, useState } from 'react';

// Hash routing: the admin can be mounted at any path in the host app and
// the server only ever has to answer for that one path.
const current = () => window.location.hash.replace(/^#/, '') || '/';

export function navigate(path) {
    window.location.hash = path;
}

export function usePath() {
    const [path, setPath] = useState(current);

    useEffect(() => {
        const update = () => {
            setPath(current());
            window.scrollTo(0, 0);
        };

        window.addEventListener('hashchange', update);

        return () => window.removeEventListener('hashchange', update);
    }, []);

    return path;
}

export function Link({ to, className, children, ...props }) {
    return (
        <a href={`#${to}`} className={className} {...props}>
            {children}
        </a>
    );
}

/**
 * Match a path against patterns like "/products/:id"
 */
export function match(pattern, path) {
    const patternParts = pattern.split('/').filter(Boolean);
    const pathParts = path.split('?')[0].split('/').filter(Boolean);

    if (patternParts.length !== pathParts.length) {
        return null;
    }

    const params = {};

    for (let i = 0; i < patternParts.length; i++) {
        if (patternParts[i].startsWith(':')) {
            params[patternParts[i].slice(1)] = pathParts[i];
        } else if (patternParts[i] !== pathParts[i]) {
            return null;
        }
    }

    return params;
}
