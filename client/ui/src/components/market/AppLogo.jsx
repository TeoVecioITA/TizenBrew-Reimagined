import { useState } from 'preact/hooks';

function initials(name) {
    const words = name.split(/[\s\-_:.,()+/]+/).filter(Boolean);
    return words.slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || '?';
}

// Decorative: the name of the app is always next to it.
export default function AppLogo({ app }) {
    const [failedUrl, setFailedUrl] = useState(null);

    if (!app.icon || failedUrl === app.icon) {
        return (
            <span className="market-logo market-logo-text" aria-hidden="true" style={{ backgroundColor: app.category ? app.category.color : '#5C677D' }}>
                {initials(app.name)}
            </span>
        );
    }

    // `loading` and `referrerPolicy` have to be set before `src`, which starts the download.
    return (
        <span className="market-logo" aria-hidden="true">
            <img
                key={app.icon}
                alt=""
                width="56"
                height="56"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailedUrl(app.icon)}
                src={app.icon}
            />
        </span>
    );
}
