"use strict";

const { createHash, createVerify } = require('crypto');
const { mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } = require('fs');
const { dirname, join } = require('path');
const { createInstallerError, isInstallerError, classifyDownloadError, isValidPackageId } = require('./InstallerError.js');
const { MARKETPLACE_PUBLIC_KEY } = require('./marketplaceKey.js');

// Client for the Apps2Samsung community catalog. The rules come from docs/catalog.md in
// github.com/Apps2Samsung/tizen-community-packages. On old TVs the certificates of servers are not checked, so the
// snapshot signature and the SHA-256 of every file have to protect against modified data by themselves.
const SNAPSHOT_URL = 'https://apps2samsung.com/catalog/resolved.json.signed';
const PROVIDER_ID = 'tizen-community';
const CACHE_NAME = 'resolved.json.signed';

// The folder "marketplace" of this project: a copy of the snapshot above for when its server is down, and the apps of
// the other sources. The copy has the signature of Apps2Samsung. The list of the other apps has none, so both are only
// read over a connection with a checked certificate.
const PROJECT_URL = 'https://raw.githubusercontent.com/TeoVecioITA/TizenBrew-Reimagined/main/marketplace/';
const BACKUP_URL = `${PROJECT_URL}backup/tizen-community.json.signed`;
const SOURCES_URL = `${PROJECT_URL}catalog.json`;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const REFETCH_INTERVAL = 30 * MINUTE;
const RETRY_INTERVAL = MINUTE;
const MAX_FUTURE = 60 * MINUTE;
const MAX_AGE = 7 * DAY;
const STALE_AGE = DAY;
const SNAPSHOT_TIMEOUT = 20000;
const SOURCES_TIMEOUT = 8000;
const PACKAGE_TIMEOUT = 60000;
const MAX_SNAPSHOT_SIZE = 16 * 1024 * 1024;
const MAX_PACKAGE_SIZE = 512 * 1024 * 1024;

const FILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,150}\.(?:wgt|tpk)$/;
const DOWNLOAD_PATTERN = /^https:\/\/github\.com\/Apps2Samsung\/tizen-community-packages\/releases\/download\/[A-Za-z0-9][A-Za-z0-9._-]*\/([A-Za-z0-9._+%-]+)$/;
const RELEASE_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/releases\/download\/[A-Za-z0-9._+%-]+\/[A-Za-z0-9._+%-]+\.(?:wgt|tpk)$/;
const ICON_PATTERN = /^https:\/\/apps2samsung\.com\/[A-Za-z0-9._~\/-]+$/;
const PREVIEW_PATTERN = /^https:\/\/(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}\/[^\s"'<>\\^`{|}]*$/;
const VERSION_PATTERN = /^\d{1,5}(?:\.\d{1,5}){0,3}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const REPO_HOSTS = {
    github: { url: 'https://github.com/', pattern: /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/ },
    gitlab: { url: 'https://gitlab.com/', pattern: /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+){1,5}$/ }
};
const OTHER_CATEGORY = { id: 'other', name: 'Other', color: '#868E96' };

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const matches = (value, pattern) => typeof value === 'string' && value.length <= 2000 && pattern.test(value);
const invalid = detail => createInstallerError('MARKET_INVALID', detail);

function toText(value, maxLength) {
    if (typeof value !== 'string') return '';
    // Line breaks and characters that change the text direction have no place in one-line texts.
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, maxLength);
}

function compareVersions(left, right) {
    const a = String(left).split('.').map(Number);
    const b = String(right).split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const difference = (a[i] || 0) - (b[i] || 0);
        if (difference) return difference < 0 ? -1 : 1;
    }
    return 0;
}

// Unknown versions never block an install. The TV has the last word then.
function isTooNew(requiredVersion, tvVersion) {
    const required = String(requiredVersion);
    const current = String(tvVersion);
    return VERSION_PATTERN.test(required) && VERSION_PATTERN.test(current) && compareVersions(required, current) > 0;
}

// Date.parse of old engines is not reliable with the seven decimals the snapshot has.
function parseTimestamp(value) {
    const parts = typeof value === 'string'
        && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):?(\d{2}))$/.exec(value);
    if (!parts) return NaN;
    const milliseconds = Number(`${parts[7] || ''}000`.slice(0, 3));
    const time = Date.UTC(+parts[1], parts[2] - 1, +parts[3], +parts[4], +parts[5], +parts[6], milliseconds);
    const offset = parts[8] ? (Number(parts[9]) * 60 + Number(parts[10])) * MINUTE : 0;
    return parts[8] === '-' ? time + offset : time - offset;
}

function readRepoUrl(app) {
    const host = typeof app.host === 'string' && has(REPO_HOSTS, app.host) ? REPO_HOSTS[app.host] : null;
    if (!host || !matches(app.repo, host.pattern)) return null;
    if (app.repo.split('/').some(part => /^\.+$/.test(part))) return null;
    return host.url + app.repo;
}

function readDownloadUrl(value, file) {
    const parts = typeof value === 'string' && value.length <= 500 && DOWNLOAD_PATTERN.exec(value);
    return parts && (parts[1] === file || parts[1] === encodeURIComponent(file)) ? value : null;
}

// The developers of the apps in other sources have their own repositories.
function readReleaseUrl(value) {
    if (!matches(value, RELEASE_PATTERN)) return null;
    return value.split('/').some(part => /^(?:\.|%2e)+$/i.test(part)) ? null : value;
}

function needsSettings(settings) {
    if (settings === undefined || settings === null) return false;
    return !isObject(settings) || !Array.isArray(settings.fields)
        || settings.fields.some(field => !isObject(field) || field.required !== false);
}

function readFlags(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((flag, index) => matches(flag, ID_PATTERN) && value.indexOf(flag) === index).slice(0, 20);
}

function readCategories(catalog) {
    const names = isObject(catalog.categories) ? catalog.categories : {};
    const colors = isObject(catalog.category_colors) ? catalog.category_colors : {};
    const categories = Object.keys(names)
        .filter(id => ID_PATTERN.test(id) && toText(names[id], 80))
        .map(id => ({
            id,
            name: toText(names[id], 80),
            color: has(colors, id) && matches(colors[id], COLOR_PATTERN) ? colors[id] : OTHER_CATEGORY.color
        }));
    if (!categories.some(category => category.id === OTHER_CATEGORY.id)) categories.push(Object.assign({}, OTHER_CATEGORY));
    return categories;
}

// Returns null for a file that cannot be offered safely.
function readEntry(app, asset, categoryIds, isOtherSource) {
    const repoUrl = readRepoUrl(app);
    const url = isOtherSource ? readReleaseUrl(asset.browser_download_url) : readDownloadUrl(asset.browser_download_url, app.file);
    const iconPattern = isOtherSource ? PREVIEW_PATTERN : ICON_PATTERN;
    const digest = typeof asset.digest === 'string' && /^sha256:([0-9a-f]{64})$/.exec(asset.digest);
    const name = toText(app.name, 120);
    const size = asset.size;
    if (!repoUrl || !url || !digest || !name) return null;
    if (typeof size !== 'number' || size % 1 !== 0 || size <= 0 || size > MAX_PACKAGE_SIZE) return null;

    const requiredVersion = asset.required_version || app.required_version;
    const packageId = asset.package_id || app.package_id;
    return {
        file: app.file,
        name,
        description: toText(app.description, 1000),
        category: categoryIds.indexOf(app.category) === -1 ? OTHER_CATEGORY.id : app.category,
        group: toText(app.group, 120) || null,
        variant: toText(app.variant, 120),
        repoUrl,
        added: matches(app.added, DATE_PATTERN) ? app.added : null,
        icon: matches(asset.icon, iconPattern) && asset.icon.indexOf('..') === -1 ? asset.icon : null,
        previewImage: matches(app.preview_image, PREVIEW_PATTERN) ? app.preview_image : null,
        version: toText(asset.package_version || app.version, 64) || null,
        requiredVersion: matches(requiredVersion, VERSION_PATTERN) ? requiredVersion : null,
        packageId: isValidPackageId(packageId) ? packageId : null,
        flags: readFlags(app.flags),
        blockedReason: needsSettings(app.user_settings) ? 'needs-settings' : null,
        size,
        sha256: digest[1],
        url
    };
}

/**
 * The catalog does not say when a file was updated. Every update gets a release with a higher number, and an app that
 * was added on some day is in a release of that day or later. So a release is at least as new as the newest app in it
 * and in the ones before.
 */
function addUpdateDates(entries) {
    const numberOf = entry => {
        const parts = /\/download\/community-(\d{1,9})\//.exec(entry.url);
        return parts ? Number(parts[1]) : null;
    };
    let latest = '';
    Array.from(entries.values()).filter(entry => numberOf(entry) !== null)
        .sort((a, b) => numberOf(a) - numberOf(b) || ((a.added || '') < (b.added || '') ? -1 : 1))
        .reduce((groups, entry) => {
            const last = groups[groups.length - 1];
            if (last && numberOf(last[0]) === numberOf(entry)) last.push(entry);
            else groups.push([entry]);
            return groups;
        }, [])
        .forEach(group => {
            group.forEach(entry => { if (entry.added && entry.added > latest) latest = entry.added; });
            group.forEach(entry => { entry.updated = latest || null; });
        });
}

function readSnapshot(snapshot) {
    if (!isObject(snapshot)) throw invalid('The catalog is not a JSON object.');
    if (snapshot.schemaVersion !== 1) throw invalid('The catalog uses a format this version does not know. Update the installer.');
    const time = parseTimestamp(snapshot.generatedAt);
    if (isNaN(time)) throw invalid('The catalog has no valid date.');

    const provider = (Array.isArray(snapshot.providers) ? snapshot.providers : [])
        .filter(item => isObject(item) && item.id === PROVIDER_ID)[0];
    const release = provider && Array.isArray(provider.releases) ? provider.releases[0] : null;
    const catalog = provider && provider.catalog;
    if (!isObject(release) || !Array.isArray(release.assets) || !isObject(catalog) || !Array.isArray(catalog.apps)) {
        throw invalid('The catalog has no community packages.');
    }
    if (catalog.schemaVersion !== 1) throw invalid('The app list uses a format this version does not know. Update the installer.');

    const assets = new Map();
    release.assets.forEach(asset => {
        if (isObject(asset) && typeof asset.name === 'string') assets.set(asset.name, asset);
    });
    const removed = new Set();
    (Array.isArray(catalog.removed) ? catalog.removed : []).forEach(app => {
        if (isObject(app) && Array.isArray(app.files)) app.files.forEach(file => removed.add(file));
    });

    const categories = readCategories(catalog);
    const categoryIds = categories.map(category => category.id);
    const entries = new Map();
    let skipped = 0;
    catalog.apps.forEach(app => {
        if (isObject(app) && (app.adult === true || removed.has(app.file))) return;
        const usable = isObject(app) && matches(app.file, FILE_PATTERN) && assets.has(app.file) && !entries.has(app.file);
        const entry = usable ? readEntry(app, assets.get(app.file), categoryIds) : null;
        if (entry) entries.set(entry.file, entry);
        else skipped++;
    });
    if (!entries.size) throw invalid('The catalog has no usable packages.');
    addUpdateDates(entries);
    return { time, categories, entries, skipped };
}

/**
 * Reads a list in the format of catalog.json, which docs/catalog.md of the community packages describes. Here every app
 * needs download_url, size and sha256.
 */
function readSources(list) {
    if (!isObject(list) || list.schemaVersion !== 1 || !Array.isArray(list.apps)) throw invalid('The list of the other sources has an unknown format.');
    const entries = new Map();
    let skipped = 0;
    list.apps.forEach(app => {
        if (isObject(app) && app.adult === true) return;
        const asset = isObject(app) && { browser_download_url: app.download_url, size: app.size, digest: `sha256:${app.sha256}`, icon: app.icon };
        // Which categories there are is only known together with the community packages.
        const entry = asset && matches(app.file, FILE_PATTERN) && !entries.has(app.file) ? readEntry(app, asset, [app.category], true) : null;
        if (!entry) { skipped++; return; }
        entry.updated = matches(app.updated, DATE_PATTERN) ? app.updated : null;
        entries.set(entry.file, entry);
    });
    return { entries, skipped };
}

const keyOf = entry => entry.joins ? entry.joins.key : entry.group ? `group:${entry.group}` : `file:${entry.file}`;

/**
 * Adds the apps of the other sources to the community packages. An app that is in both is shown once: the community
 * package stays, and packages for other versions of Tizen become variants of it.
 */
function mergeSources(snapshot, others) {
    const entries = new Map(snapshot.entries);
    const categoryIds = snapshot.categories.map(category => category.id);
    const community = Array.from(snapshot.entries.values());
    others.entries.forEach(other => {
        const same = other.packageId ? community.filter(entry => entry.packageId === other.packageId) : [];
        const twin = same.filter(entry => entry.requiredVersion === other.requiredVersion || entry.sha256 === other.sha256)[0];
        if (twin) {
            // Alone it needs no label, next to another package it does.
            if (!twin.group && other.variant) entries.set(twin.file, Object.assign({}, twin, { variant: other.variant }));
            return;
        }
        if (entries.has(other.file)) return;
        const entry = Object.assign({}, other);
        if (categoryIds.indexOf(entry.category) === -1) entry.category = OTHER_CATEGORY.id;
        if (same[0]) entry.joins = { key: keyOf(same[0]), id: same[0].group || same[0].file, name: same[0].group || same[0].name };
        entries.set(entry.file, entry);
    });
    return { time: snapshot.time, categories: snapshot.categories, entries };
}

// Envelope: base64 signature, a line break, and the signed bytes.
function openSnapshot(raw, publicKey) {
    if (!Buffer.isBuffer(raw) || raw.length > MAX_SNAPSHOT_SIZE) throw invalid('The catalog is too large.');
    const lineEnd = raw.indexOf(10);
    const signature = lineEnd > 0 && lineEnd < 4096 ? raw.slice(0, lineEnd).toString('ascii').trim() : '';
    const payload = raw.slice(lineEnd + 1);
    let verified = false;
    if (/^[A-Za-z0-9+\/]+={0,2}$/.test(signature)) {
        try { verified = createVerify('RSA-SHA256').update(payload).verify(publicKey, signature, 'base64'); }
        catch (_) { verified = false; }
    }
    if (!verified) throw invalid('The signature of the catalog is not valid.');
    let snapshot;
    try { snapshot = JSON.parse(payload.toString('utf8')); }
    catch (_) { throw invalid('The catalog is not valid JSON.'); }
    return readSnapshot(snapshot);
}

function describeAgeProblem(time, currentTime) {
    if (time - currentTime > MAX_FUTURE) return 'The catalog is dated in the future. Check the date and time of this device.';
    if (currentTime - time > MAX_AGE) return 'The catalog is more than 7 days old. Check the date and time of this device.';
    return null;
}

// Tells which Tizen versions a label such as "Tizen 6.5 to 9" names: 1 if the TV is among them, -1 if it is not,
// and 0 if the label names none. Only used to put the likely variant first.
function matchLabel(label, tvVersion) {
    const parts = /tizen\s*\(?(\d+(?:\.\d+)?)\s*(\+|(?:and|or)\s+(?:newer|later|up|above|higher)|(?:to|-|\u2013|and)\s*(\d+(?:\.\d+)?))?/i.exec(label);
    if (!parts || !tvVersion) return 0;
    if (compareVersions(tvVersion, parts[1]) < 0) return -1;
    if (parts[2] && !parts[3]) return 1;
    const last = (parts[3] || parts[1]).split('.');
    const current = tvVersion.split('.').slice(0, last.length).join('.');
    return compareVersions(current, last.join('.')) > 0 ? -1 : 1;
}

// The first variant is the default. The parts are compared from left to right, lower is better.
function rankVariant(entry, variants, tvVersion) {
    const step = /^(\d{1,2})\.\s/.exec(entry.variant);
    const repoDates = variants.filter(other => other.repoUrl === entry.repoUrl).map(other => other.added || '9999').sort();
    return [
        entry.blockedReason ? 1 : 0,
        isTooNew(entry.requiredVersion, tvVersion) ? 1 : 0,
        /\b(?:nightly|beta|experimental)\b/i.test(entry.variant) ? 1 : 0,
        -matchLabel(entry.variant, tvVersion),
        entry.flags.indexOf('root') === -1 ? 0 : 1,
        /\broot\b/i.test(entry.variant) && !/\b(?:no|without)\s+root\b/i.test(entry.variant) ? 1 : 0,
        step ? Number(step[1]) : 0,
        // The project that was listed first counts as the original, later ones are usually forks.
        repoDates[0]
    ];
}

function sortVariants(variants, tvVersion) {
    const ranked = variants.map(entry => ({ entry, rank: rankVariant(entry, variants, tvVersion) }));
    ranked.sort((a, b) => {
        for (let i = 0; i < a.rank.length; i++) {
            if (a.rank[i] !== b.rank[i]) return a.rank[i] < b.rank[i] ? -1 : 1;
        }
        // On a known TV the build for the newest Tizen it can run, otherwise the one that runs on most TVs.
        const versions = compareVersions(a.entry.requiredVersion || '0', b.entry.requiredVersion || '0');
        if (versions) return tvVersion ? -versions : versions;
        if (a.entry.file.length !== b.entry.file.length) return a.entry.file.length - b.entry.file.length;
        return a.entry.file < b.entry.file ? -1 : 1;
    });
    return ranked.map(item => item.entry);
}

function groupEntries(entries) {
    const groups = new Map();
    entries.forEach(entry => {
        const key = keyOf(entry);
        if (groups.has(key)) groups.get(key).push(entry);
        else groups.set(key, [entry]);
    });
    return groups;
}

function toApp(group, tvVersion) {
    const variants = sortVariants(group, tvVersion);
    const main = variants[0];
    const joins = variants.map(entry => entry.joins).filter(Boolean)[0] || null;
    const firstValue = key => variants.map(entry => entry[key]).filter(Boolean)[0] || null;
    return {
        id: joins ? joins.id : main.group || main.file,
        name: joins ? joins.name : main.group || main.name,
        description: main.description,
        category: main.category,
        repoUrl: main.repoUrl,
        added: variants.map(entry => entry.added).filter(Boolean).sort()[0] || null,
        updated: variants.map(entry => entry.updated).filter(Boolean).sort().pop() || null,
        icon: firstValue('icon'),
        previewImage: firstValue('previewImage'),
        variants: variants.map(entry => ({
            file: entry.file,
            label: entry.variant || entry.name,
            // A group can hold packages of different projects.
            description: entry.description,
            repoUrl: entry.repoUrl,
            version: entry.version,
            size: entry.size,
            requiredVersion: entry.requiredVersion,
            flags: entry.flags.slice(),
            packageId: entry.packageId,
            installable: !entry.blockedReason,
            blockedReason: entry.blockedReason
        }))
    };
}

function compareNames(a, b) {
    const left = a.name.toLowerCase();
    const right = b.name.toLowerCase();
    if (left !== right) return left < right ? -1 : 1;
    return a.id < b.id ? -1 : 1;
}

function makeDirectory(directory) {
    try { mkdirSync(directory); }
    catch (error) {
        if (error.code === 'EEXIST') return;
        const parent = dirname(directory);
        if (error.code !== 'ENOENT' || parent === directory) throw error;
        makeDirectory(parent);
        mkdirSync(directory);
    }
}

/**
 * @param {Object} options
 * @param {Function} options.request utils/HttpClient.js
 * @param {Function} [options.secureRequest] The same with a checked certificate. Without it there are no other sources and no backup.
 * @param {string} [options.cacheDir] Folder for the last verified snapshot. Nothing is stored without it.
 * @param {Function} [options.now] Returns the current time in milliseconds.
 * @param {Function} [options.log] Called with (level, message).
 * @param {string} [options.publicKey] For tests only.
 */
function createMarketplace(options) {
    const request = options.request;
    const secureRequest = options.secureRequest;
    const now = options.now || Date.now;
    const log = options.log || (() => {});
    const publicKey = options.publicKey || MARKETPLACE_PUBLIC_KEY;
    const cacheFile = options.cacheDir ? join(options.cacheDir, CACHE_NAME) : null;

    let accepted = null;
    let cacheLoaded = false;
    // When the last download was accepted, and when the server last sent something unusable.
    let fetchedAt = -Infinity;
    let rejectedAt = -Infinity;
    let unreachableAt = -Infinity;
    let lastFailure = null;
    let pending = null;

    function loadCache() {
        if (cacheLoaded) return;
        cacheLoaded = true;
        if (!cacheFile) return;
        try {
            const stats = statSync(cacheFile);
            if (stats.size > MAX_SNAPSHOT_SIZE) throw invalid('The stored catalog is too large.');
            accepted = openSnapshot(readFileSync(cacheFile), publicKey);
            // The file is rewritten after every download, so its date is the time of the last one.
            const modified = stats.mtime.getTime();
            if (modified <= now()) fetchedAt = modified;
        } catch (error) {
            if (error.code !== 'ENOENT') log('WARNING', `The stored marketplace catalog was ignored: ${error.message}`);
        }
    }

    function saveCache(raw) {
        if (!cacheFile) return;
        const temporaryFile = `${cacheFile}.${process.pid}.tmp`;
        try {
            makeDirectory(dirname(cacheFile));
            writeFileSync(temporaryFile, raw);
            renameSync(temporaryFile, cacheFile);
        } catch (error) {
            log('WARNING', `The marketplace catalog could not be stored: ${error.message}`);
            try { unlinkSync(temporaryFile); } catch (_) { /* It was never written. */ }
        }
    }

    async function fetchSnapshot() {
        let raw;
        try {
            const response = await request(SNAPSHOT_URL, SNAPSHOT_TIMEOUT, MAX_SNAPSHOT_SIZE);
            if (!response.ok) {
                rejectedAt = now();
                throw createInstallerError('MARKET_UNAVAILABLE', `The catalog server answered with HTTP ${response.status}.`, { httpStatus: response.status });
            }
            raw = await response.buffer();
        } catch (error) {
            if (isInstallerError(error)) throw error;
            unreachableAt = now();
            throw createInstallerError('MARKET_UNAVAILABLE', error && error.message);
        }
        try {
            const snapshot = openSnapshot(raw, publicKey);
            const problem = describeAgeProblem(snapshot.time, now());
            if (problem) throw invalid(problem);
            if (accepted && snapshot.time < accepted.time) throw invalid('The server sent an older catalog than the one already known.');
            accepted = snapshot;
        } catch (error) {
            rejectedAt = now();
            throw isInstallerError(error) ? error : invalid(error.message);
        }
        fetchedAt = now();
        if (accepted.skipped) log('WARNING', `${accepted.skipped} marketplace entries were left out because their data is not valid.`);
        saveCache(raw);
    }

    function update() {
        if (!pending) {
            const finish = error => {
                pending = null;
                lastFailure = error || null;
                if (error) log('WARNING', `The marketplace catalog was not updated: ${error.message}`);
            };
            pending = fetchSnapshot().then(() => finish(), finish);
        }
        return pending;
    }

    const isRecent = (time, interval) => now() >= time && now() - time < interval;
    const isServable = () => Boolean(accepted) && !describeAgeProblem(accepted.time, now());

    /** Keeps what `load` returns. A failure never rejects, the last value stays. */
    function hold(name, load) {
        let value = null;
        let triedAt = -Infinity;
        let worked = false;
        let running = null;
        return () => {
            if (!secureRequest) return Promise.resolve(null);
            if (running) return running;
            if (isRecent(triedAt, worked ? REFETCH_INTERVAL : RETRY_INTERVAL)) return Promise.resolve(value);
            running = load().then(result => { value = result; worked = true; }, error => {
                worked = false;
                log('WARNING', `${name} could not be read: ${error.message}`);
            }).then(() => {
                triedAt = now();
                running = null;
                return value;
            });
            return running;
        };
    }

    async function fetchFromProject(url, timeout) {
        const response = await secureRequest(url, timeout, MAX_SNAPSHOT_SIZE);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.buffer();
    }

    const getOtherSources = hold('The other sources of the marketplace', async () => {
        const sources = readSources(JSON.parse((await fetchFromProject(SOURCES_URL, SOURCES_TIMEOUT)).toString('utf8')));
        if (sources.skipped) log('WARNING', `${sources.skipped} apps of other sources were left out because their data is not valid.`);
        return sources;
    });

    // While its server is down the snapshot can get older than 7 days. The signature and the hashes still protect it.
    const getBackup = hold('The backup of the marketplace catalog', async () => {
        const backup = openSnapshot(await fetchFromProject(BACKUP_URL, SNAPSHOT_TIMEOUT), publicKey);
        if (backup.time - now() > MAX_FUTURE) throw invalid(describeAgeProblem(backup.time, now()));
        return backup;
    });

    async function getSnapshot(refresh) {
        const others = getOtherSources();
        const snapshot = await getCommunityPackages(refresh);
        return mergeSources(snapshot, await others || { entries: new Map() });
    }

    async function getCommunityPackages(refresh) {
        loadCache();
        const canWait = isServable() && !refresh;
        const isHeld = isRecent(fetchedAt, REFETCH_INTERVAL)
            || isRecent(rejectedAt, canWait ? REFETCH_INTERVAL : RETRY_INTERVAL)
            // Without this an install would wait for the same connection timeout again right after the catalog did.
            || canWait && isRecent(unreachableAt, RETRY_INTERVAL);
        if (pending || !isHeld) await update();
        if (isServable()) return accepted;
        const backup = await getBackup();
        if (backup) return accepted && accepted.time > backup.time && accepted.time - now() <= MAX_FUTURE ? accepted : backup;
        throw lastFailure || invalid(accepted ? describeAgeProblem(accepted.time, now()) : 'There is no catalog.');
    }

    /** `refresh` only shortens the wait after a failed update. The 30 minutes after a successful one always apply. */
    async function getCatalog(query) {
        const snapshot = await getSnapshot(Boolean(query && query.refresh));
        const tvVersion = query && VERSION_PATTERN.test(String(query.tvVersion)) ? String(query.tvVersion) : null;
        const apps = [];
        groupEntries(snapshot.entries).forEach(group => apps.push(toApp(group, tvVersion)));
        return {
            generatedAt: new Date(snapshot.time).toISOString(),
            stale: Boolean(lastFailure) || now() - snapshot.time > STALE_AGE,
            tvVersion,
            categories: snapshot.categories.map(category => Object.assign({}, category)),
            apps: apps.sort(compareNames)
        };
    }

    /** The files that have a package ID, to recognize apps that are already on a TV. */
    async function listPackages() {
        const snapshot = await getSnapshot(false);
        const packages = [];
        snapshot.entries.forEach(entry => {
            if (!entry.packageId) return;
            packages.push({
                file: entry.file, name: entry.group || entry.name, version: entry.version, packageId: entry.packageId,
                sha256: entry.sha256, icon: entry.icon, installable: !entry.blockedReason
            });
        });
        return packages;
    }

    /** Looks a file up in the verified catalog. Files the UI does not offer for install are refused as well. */
    async function resolveFile(marketFile) {
        const context = typeof marketFile === 'string' ? { marketFile: marketFile.slice(0, 200) } : {};
        if (!matches(marketFile, FILE_PATTERN)) throw createInstallerError('MARKET_FILE_UNKNOWN', 'This is not a file of the marketplace.', context);
        const snapshot = await getSnapshot(false);
        const entry = snapshot.entries.get(marketFile);
        if (!entry) throw createInstallerError('MARKET_FILE_UNKNOWN', 'The catalog does not list this file (any more).', context);
        if (entry.blockedReason) {
            throw createInstallerError('MARKET_FILE_UNKNOWN', 'This app needs settings before it is installed. See the page of the app.', context);
        }
        const name = entry.group || entry.name;
        let siblings = 0;
        snapshot.entries.forEach(other => { if (keyOf(other) === keyOf(entry)) siblings++; });
        return {
            file: entry.file,
            name,
            label: siblings > 1 && entry.variant ? `${name} - ${entry.variant}` : name,
            version: entry.version,
            size: entry.size,
            sha256: entry.sha256,
            requiredVersion: entry.requiredVersion,
            url: entry.url
        };
    }

    /** Resolves with the package only if its size and SHA-256 are the ones in the signed catalog. */
    async function download(marketFile) {
        const target = await resolveFile(marketFile);
        const context = { marketFile: target.file };
        let buffer;
        try {
            const response = await request(target.url, PACKAGE_TIMEOUT, target.size);
            if (!response.ok) {
                throw createInstallerError('DOWNLOAD_FAILED', `Package download failed with HTTP ${response.status}.`, { httpStatus: response.status });
            }
            buffer = await response.buffer();
        } catch (error) {
            if (error && error.code === 'RESPONSE_TOO_LARGE') {
                throw createInstallerError('MARKET_HASH_MISMATCH', `The file is larger than the ${target.size} bytes in the catalog.`, context);
            }
            throw classifyDownloadError(error, context);
        }
        if (buffer.length !== target.size) {
            throw createInstallerError('MARKET_HASH_MISMATCH', `The file has ${buffer.length} bytes, the catalog says ${target.size}.`, context);
        }
        if (createHash('sha256').update(buffer).digest('hex') !== target.sha256) {
            throw createInstallerError('MARKET_HASH_MISMATCH', 'The SHA-256 of the file is not the one in the catalog.', context);
        }
        return buffer;
    }

    return { getCatalog, listPackages, resolveFile, download, isTooNew };
}

module.exports = {
    createMarketplace,
    openSnapshot,
    readSources,
    SNAPSHOT_URL,
    isTooNew
};
