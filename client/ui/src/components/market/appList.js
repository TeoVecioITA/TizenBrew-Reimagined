// A file with a list of apps: a bundle to share, or the apps of a TV to install again later. It holds names and
// sources, never the apps themselves. Someone else may have written it, so every field is checked.

export const LIST_ENDING = '.tbapps';
export const MAX_LIST_SIZE = 1024 * 1024;
export const MAX_LIST_APPS = 50;
const TYPE = 'tizenbrew-apps';
const VERSION = 1;
const repoPattern = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

function toText(value, maxLength) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, maxLength);
}

/** "owner/name" from that text or from the address of its page, otherwise null. */
export function readRepo(value) {
    const text = String(value || '').trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').split(/[?#]/)[0];
    const repo = text.split('/').slice(0, 2).join('/').replace(/\.git$/i, '');
    return repoPattern.test(repo) ? repo : null;
}

/** Tells two entries apart, and is what the install queue calls an app. */
export const sourceOf = app => app.marketFile || app.repo || null;
const keyOf = app => (app.marketFile ? `market:${app.marketFile}` : app.repo ? `repo:${app.repo.toLowerCase()}` : `name:${app.packageId || app.name}`);

function prepareEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = toText(raw.name, 80);
    const marketFile = toText(raw.marketFile, 200);
    const repo = !marketFile && typeof raw.repo === 'string' && repoPattern.test(raw.repo) ? raw.repo : null;
    if (!name && !marketFile && !repo) return null;
    const entry = { name: name || repo || marketFile };
    if (marketFile && !/[\\/]/.test(marketFile)) entry.marketFile = marketFile;
    if (repo) entry.repo = repo;
    const packageId = toText(raw.packageId, 100);
    if (packageId) entry.packageId = packageId;
    return entry;
}

function prepareEntries(raw) {
    const seen = {};
    return (Array.isArray(raw) ? raw : []).map(prepareEntry).filter(entry => {
        if (!entry || seen[keyOf(entry)]) return false;
        seen[keyOf(entry)] = true;
        return true;
    }).slice(0, MAX_LIST_APPS);
}

/** Returns { file: { name, content }, apps }. */
export function writeList(name, entries, date = new Date()) {
    const title = toText(name, 60);
    const apps = prepareEntries(entries);
    const fileName = title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'apps';
    return {
        file: {
            name: `${fileName}${LIST_ENDING}`,
            content: `${JSON.stringify({ type: TYPE, version: VERSION, name: title, createdAt: date.toISOString(), apps }, null, 2)}\n`
        },
        apps
    };
}

/** Returns { name, apps } or { error } with FILE_INVALID or FILE_TOO_NEW. */
export function readList(text) {
    let data;
    try { data = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (_) { return { error: 'FILE_INVALID' }; }
    if (!data || data.type !== TYPE || !Number.isInteger(data.version) || data.version < 1) return { error: 'FILE_INVALID' };
    if (data.version > VERSION) return { error: 'FILE_TOO_NEW' };
    const apps = prepareEntries(data.apps);
    return apps.length ? { name: toText(data.name, 60), apps } : { error: 'FILE_INVALID' };
}

/**
 * Finds the apps of a list in the catalog. The file of an app can have another name by now, then its package ID counts.
 * The name and the logo of a marketplace app come from the catalog and not from the list.
 */
export function resolveApps(apps, catalog) {
    const variants = [];
    catalog.apps.forEach(app => app.variants.forEach(variant => variants.push({ app, variant })));
    return apps.map(entry => {
        if (entry.repo) return { ...entry, key: keyOf(entry), state: 'github' };
        const sameId = entry.packageId ? variants.filter(({ variant }) => variant.packageId === entry.packageId) : [];
        const found = entry.marketFile && variants.filter(({ variant }) => variant.file === entry.marketFile)[0]
            || sameId.filter(({ variant }) => variant.installable)[0] || sameId[0];
        if (!found) return { ...entry, key: keyOf(entry), state: entry.marketFile ? 'missing' : 'file' };
        const { app, variant } = found;
        return {
            name: app.variants.length > 1 ? `${app.name} (${variant.label})` : app.name,
            icon: app.icon,
            category: app.category,
            marketFile: variant.file,
            packageId: variant.packageId,
            requiredVersion: variant.requiredVersion,
            isRoot: variant.flags.indexOf('root') !== -1,
            key: `market:${variant.file}`,
            state: variant.installable ? 'market' : 'missing'
        };
    });
}

/** Whether the app is on the TV already, by the list that the TV sent. */
export function isOnTv(app, installed) {
    return installed.some(item => (app.packageId && item.packageId === app.packageId)
        || (app.repo && item.repo && item.repo.toLowerCase() === app.repo.toLowerCase())
        || (!app.packageId && app.marketFile && item.marketFile === app.marketFile));
}
