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
        updated: asText(raw.updated),
        icon: safeUrl(raw.icon),
        previewImage: safeUrl(raw.previewImage),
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

// One wrong letter in a short word, two in a long one. The end of the name may still be missing.
function isSimilar(word, part) {
    const allowed = word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
    if (!allowed) return part.indexOf(word) === 0;
    let row = Array.from({ length: part.length + 1 }, (_, index) => index);
    let previous = null;
    for (let i = 1; i <= word.length; i++) {
        const next = [i];
        for (let j = 1; j <= part.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (word[i - 1] === part[j - 1] ? 0 : 1));
            // Two letters that changed places are one mistake.
            if (previous && word[i - 1] === part[j - 2] && word[i - 2] === part[j - 1]) next[j] = Math.min(next[j], previous[j - 2] + 1);
        }
        previous = row;
        row = next;
    }
    return Math.min(...row) <= allowed;
}

// Apps whose name matches come first: many descriptions mention other apps.
export function searchApps(apps, query) {
    const words = simplify(query).split(/\s+/).filter(Boolean);
    if (!words.length) return apps;
    const found = apps.filter(app => words.every(word => app.searchText.indexOf(word) !== -1));
    // A typing mistake only counts when nothing was written that way.
    if (!found.length) return apps.filter(app => words.every(word => app.searchName.split(/[^\p{L}\p{N}]+/u).some(part => isSimilar(word, part))));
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
function isWithinDays(date, now) {
    const time = Date.parse(date);
    return !isNaN(time) && now - time < RECENT_DAYS * 24 * 60 * 60 * 1000;
}
export const isRecent = (app, now = Date.now()) => isWithinDays(app.added, now);
/** A new version of an app that was there before. */
export const isUpdated = (app, now = Date.now()) => !isRecent(app, now) && isWithinDays(app.updated, now);

/** Whether some package of the app has none of these flags. */
export const isWithout = (app, flags) => !flags.length || app.variants.some(variant => !variant.flags.some(flag => flags.indexOf(flag) !== -1));

const commonWords = /^(with|your|this|that|from|have|into|apps?|samsung|tizen|smart|client|player|video|based|using|support|which|other|also|only|more|play|stream|streaming)$/;
const wordsOf = app => app.searchText.split(/[^\p{L}\p{N}]+/u).filter((word, index, all) => word.length > 3 && !commonWords.test(word) && all.indexOf(word) === index);

/** Apps of the same category, the ones whose descriptions have the most rare words in common first. */
export function similarApps(app, apps, count = 4) {
    const others = apps.filter(item => item.id !== app.id && item.category && app.category && item.category.id === app.category.id);
    const words = wordsOf(app);
    const texts = others.map(item => ({ item, words: wordsOf(item) }));
    const weight = {};
    words.forEach(word => { weight[word] = 1 / (1 + texts.filter(entry => entry.words.indexOf(word) !== -1).length); });
    return texts.map(({ item, words: own }) => ({ item, score: own.reduce((sum, word) => sum + (weight[word] || 0), 0) }))
        .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name)).slice(0, count).map(({ item }) => item);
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
