import { readList, writeList } from './appList.js';

const PREFIX = 'bundle=';
// Longer than any bundle this page makes, and short enough for the address bar.
const MAX_CODE = 64 * 1024;

function toCode(text) {
    let binary = '';
    new TextEncoder().encode(text).forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromCode(code) {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
}

/**
 * The whole bundle is in the part after "#", which browsers never send anywhere. So no server is needed: the link
 * opens on every computer where the program is running.
 */
export function createBundleLink(name, entries) {
    const { file } = writeList(name, entries);
    return `http://127.0.0.1:8091/ui/dist/index.html/marketplace#${PREFIX}${toCode(JSON.stringify(JSON.parse(file.content)))}`;
}

/** Reads a link, or only the code in it. Returns the same as readList. */
export function readBundleLink(text) {
    const value = String(text || '').trim();
    const start = value.indexOf(PREFIX);
    const code = (start === -1 ? value : value.slice(start + PREFIX.length)).split(/[\s&]/)[0];
    if (!code || code.length > MAX_CODE || !/^[\w-]+$/.test(code)) return { error: 'FILE_INVALID' };
    try { return readList(fromCode(code)); } catch (_) { return { error: 'FILE_INVALID' }; }
}

export const hasBundle = hash => hash.replace(/^#/, '').indexOf(PREFIX) === 0;
