// Everything here comes from a file written by other people: read each field defensively and show it as plain text only.

function asText(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function asList(value) {
    return Array.isArray(value) ? value.filter(Boolean) : [];
}

export function safeUrl(value) {
    try {
        const url = new URL(asText(value));
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch (_) {
        return null;
    }
}

function ownerOf(url) {
    if (!url) return '';
    try { return decodeURIComponent(new URL(url).pathname.split('/')[1] || ''); } catch (_) { return ''; }
}

function simplify(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function compareVersions(a, b) {
    const left = String(a).split('.');
    const right = String(b).split('.');
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const difference = (parseInt(left[i], 10) || 0) - (parseInt(right[i], 10) || 0);
        if (difference) return difference;
    }
    return 0;
}

function prepareVariant(raw, app) {
    // The variants of one app can come from different projects, each with its own page and text.
    const repoUrl = safeUrl(raw.repoUrl || app.repoUrl);
    const version = asText(raw.version);
    return {
        file: asText(raw.file),
        label: asText(raw.label) || asText(raw.file),
        description: asText(raw.description) || asText(app.description),
        // Some packages were published with a placeholder in place of the number.
        version: /^v?\d/i.test(version) ? version.replace(/^v/i, '') : '',
        size: raw.size > 0 ? Number(raw.size) : 0,
        requiredVersion: /^\d/.test(asText(raw.requiredVersion)) ? asText(raw.requiredVersion) : '',
        flags: asList(raw.flags).map(asText).filter(Boolean),
        packageId: asText(raw.packageId),
        installable: raw.installable === true,
        blockedReason: raw.blockedReason || null,
        repoUrl,
        owner: ownerOf(repoUrl)
    };
}

function prepareApp(raw, categories) {
    const variants = asList(raw.variants).map(variant => prepareVariant(variant, raw)).filter(variant => variant.file);
    const name = asText(raw.name);
    if (!name || !variants.length) return null;
    const id = asText(raw.id) || variants[0].file;
    const texts = variants.map(variant => [variant.label, variant.owner, variant.description].join(' '));

    return {
        id,
        domId: `market-${encodeURIComponent(id)}`,
        name,
        category: categories[raw.category] || null,
        added: asText(raw.added),
        icon: safeUrl(raw.icon),
        variants,
        searchName: simplify(name),
        searchText: simplify([name].concat(texts).join(' '))
    };
}

export function prepareCatalog(data) {
    const byId = Object.create(null);
    const categories = asList(data.categories).map(raw => ({
        id: asText(raw.id),
        name: asText(raw.name) || asText(raw.id),
        color: /^#[\da-f]{6}$/i.test(raw.color) ? raw.color : '#5C677D'
    })).filter(category => category.id);
    categories.forEach(category => { byId[category.id] = category; });

    return { categories, apps: asList(data.apps).map(raw => prepareApp(raw, byId)).filter(Boolean) };
}

// Categories added to the catalog later keep their English name.
export function categoryName(t, category) {
    return t(`market.category.${category.id}`, { defaultValue: category.name });
}

export function sortApps(apps, order) {
    const byName = (a, b) => a.name.localeCompare(b.name);
    return apps.slice().sort(order === 'name' ? byName : (a, b) => (a.added === b.added ? byName(a, b) : a.added < b.added ? 1 : -1));
}

// Apps whose name matches come first: many descriptions mention other apps.
export function searchApps(apps, query) {
    const words = simplify(query).split(/\s+/).filter(Boolean);
    if (!words.length) return apps;
    const found = apps.filter(app => words.every(word => app.searchText.indexOf(word) !== -1));
    const fullName = words.join(' ');
    const rank = app => (app.searchName === fullName ? 0 : words.every(word => app.searchName.indexOf(word) !== -1) ? 1 : 2);
    return [0, 1, 2].reduce((list, value) => list.concat(found.filter(app => rank(app) === value)), []);
}

export function isTooNew(variant, tvVersion) {
    return !!tvVersion && !!variant.requiredVersion && compareVersions(variant.requiredVersion, tvVersion) > 0;
}

// Whether at least one package of the app can be installed on a TV with this version.
export function isCompatible(app, tvVersion) {
    return app.variants.some(variant => variant.installable && !isTooNew(variant, tvVersion));
}

const RECENT_DAYS = 14;
export function isRecent(app, now = Date.now()) {
    const added = Date.parse(app.added);
    return !isNaN(added) && now - added < RECENT_DAYS * 24 * 60 * 60 * 1000;
}

export function formatSize(bytes, language) {
    if (!bytes) return '';
    const inMegabytes = bytes >= 1000000;
    const value = bytes / (inMegabytes ? 1000000 : 1000);
    return `${value.toLocaleString(language, { maximumFractionDigits: value < 10 ? 1 : 0 })} ${inMegabytes ? 'MB' : 'KB'}`;
}

export function formatDate(value, language) {
    const date = new Date(value);
    if (!value || isNaN(date)) return '';
    return date.toLocaleDateString(language, { day: 'numeric', month: 'long', year: 'numeric' });
}
