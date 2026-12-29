import { useEffect, useState } from 'preact/hooks';

const KEY = 'tizenbrew-favorites';
const listeners = new Set();

function read() {
    try {
        const stored = JSON.parse(localStorage.getItem(KEY));
        return Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : [];
    } catch (_) { return []; }
}

let favorites = read();

function set(next) {
    favorites = next;
    listeners.forEach(listener => listener(favorites));
}

// Another tab changed them.
window.addEventListener('storage', event => { if (event.key === KEY) set(read()); });

export function toggleFavorite(id) {
    const next = favorites.indexOf(id) === -1 ? favorites.concat(id) : favorites.filter(item => item !== id);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (_) { }
    set(next);
}

/** The IDs of the marked apps, the newest mark last. */
export function useFavorites() {
    const [value, setValue] = useState(favorites);
    useEffect(() => {
        listeners.add(setValue);
        setValue(favorites);
        return () => { listeners.delete(setValue); };
    }, []);
    return value;
}
