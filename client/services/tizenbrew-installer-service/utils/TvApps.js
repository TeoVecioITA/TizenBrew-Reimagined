"use strict";

const { runCommand, outputToText } = require('./AdbShell.js');
const { createInstallerError, isValidPackageId } = require('./InstallerError.js');
const { toText } = require('./Library.js');

const LIST_TIMEOUT = 15000;

// The packages of TizenBrew itself, also when they were installed before this computer kept a list.
const OWN_APPS = {
    xvvl3S1bvH: { name: 'TizenBrew', repo: 'reisxd/TizenBrew' },
    xvvl3S1bTI: { name: 'TizenBrew Installer', repo: 'reisxd/TizenBrewInstaller' }
};

/**
 * Reads the answer to vd_applist: one block per app with lines such as "-----app_title   =Netflix-----".
 * Returns null when the text is not such a list.
 */
function parseAppList(text) {
    const count = /apps count:\s*(\d+)/i.exec(text);
    const apps = [];
    let current = {};
    const finish = () => {
        const appId = toText(current.app_tizen_id, 200);
        if (appId) {
            apps.push({
                appId,
                name: toText(current.app_title, 120),
                version: toText(current.app_version, 40),
                installedAt: /^\d{4}-\d{2}-\d{2}/.test(current.install_date || '') ? current.install_date.slice(0, 10) : null,
                size: Number(current.app_size) || 0,
                isRemovable: current.is_removable !== '0',
                // The store numbers its apps. An app that was added by hand has its package ID here, or nothing.
                isFromStore: /^\d+$/.test(toText(current.app_id))
            });
        }
        current = {};
    };
    String(text).split(/\r?\n/).forEach(line => {
        const field = /^\s*-{3,}\s*(\w+)\s*=(.*?)-{3,}\s*$/.exec(line);
        if (!field) {
            if (/^\s*-{10,}\s*$/.test(line)) finish();
            return;
        }
        // Some models may leave out the rules between the blocks.
        if (field[1] === 'app_id' && current.app_id !== undefined) finish();
        current[field[1]] = field[2].trim();
    });
    finish();
    return apps.length || count ? apps : null;
}

function readAppList(adbClient) {
    return runCommand(adbClient, 'shell:0 vd_applist', {
        timeoutMs: LIST_TIMEOUT,
        settleAfter: output => /spend time for \w+ is \[\d+\]\s*ms/i.test(outputToText(output.slice(-200))) ? 0 : null
    }).then(result => {
        const text = outputToText(result.output);
        const apps = parseAppList(text);
        if (!apps) throw createInstallerError('UNKNOWN', `The TV did not send a list of its apps. ${text.trim().slice(0, 200)}`);
        return apps;
    });
}

// The ID of a web app is its package ID, a dot and a name. Native apps can have any ID, so theirs is only
// known when it is on one of the lists.
function findPackageId(appId, knownIds) {
    const known = knownIds.filter(id => appId === id || appId.indexOf(`${id}.`) === 0).sort((a, b) => b.length - a.length)[0];
    if (known) return known;
    const web = /^([A-Za-z0-9]{10})\../.exec(appId);
    return web && isValidPackageId(web[1]) ? web[1] : null;
}

function compareVersions(left, right) {
    const read = value => {
        const parts = /^v?(\d+(?:\.\d+)*)/i.exec(String(value || '').trim());
        return parts ? parts[1].split('.').map(Number) : null;
    };
    const a = read(left);
    const b = read(right);
    if (!a || !b) return 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const difference = (a[i] || 0) - (b[i] || 0);
        if (difference) return difference < 0 ? -1 : 1;
    }
    return 0;
}

/**
 * Combines what the TV lists with what this computer installed and with the marketplace.
 * @param {Object[]|null} listed The apps on the TV, or null when it does not tell.
 * @param {Object} records The apps installed from this computer, by package ID.
 * @param {Object[]} catalog The files of the marketplace: { file, name, version, packageId, sha256, icon, installable }.
 * @param {Object} releases The newest release per repository in lower case: { tag }.
 */
function describeApps(listed, records, catalog, releases) {
    const own = id => Object.prototype.hasOwnProperty.call(OWN_APPS, id) ? OWN_APPS[id] : null;
    const source = listed || Object.keys(records).map(id => ({
        packageId: id, name: '', version: records[id].version, installedAt: String(records[id].installedAt).slice(0, 10), isRemovable: true, isFromStore: false
    }));
    const knownIds = Object.keys(records).concat(Object.keys(OWN_APPS), catalog.map(entry => entry.packageId).filter(Boolean));
    const seen = {};
    const apps = [];
    source.forEach(item => {
        const packageId = item.packageId || findPackageId(item.appId, knownIds);
        if (!packageId || seen[packageId]) return;
        seen[packageId] = true;
        const app = Object.assign({}, item, { packageId });
        const record = records[app.packageId] || null;
        const files = catalog.filter(entry => entry.packageId === app.packageId);
        // Apps from Samsung's store belong to the TV and not to this list.
        if (!record && !files.length && !own(app.packageId) && (app.isFromStore || !app.isRemovable)) return;

        // Several files can have the same package ID. Without a record nobody knows which one is installed.
        // An app that was installed from a file is the one of the marketplace when the file is the same or the only one.
        const isFromFile = record && !record.marketFile && !record.repo && !own(app.packageId);
        const entry = record && record.marketFile ? files.filter(item => item.file === record.marketFile)[0]
            : isFromFile && record.sha256 && files.filter(item => item.sha256 === record.sha256)[0]
            || (!record || isFromFile) && files.length === 1 && files[0] || null;
        const repo = record && record.repo || !entry && own(app.packageId) && own(app.packageId).repo || null;
        const isRecorded = record && (!record.version || !app.version || record.version === app.version);
        let update = null;
        if (repo) {
            const release = releases[repo.toLowerCase()];
            const isNewer = release && (isRecorded && record.tag ? record.tag !== release.tag && compareVersions(release.tag, record.tag) >= 0
                : compareVersions(release.tag, app.version) > 0);
            if (isNewer) update = { repo, version: release.tag.replace(/^v(?=\d)/i, '') };
        } else if (entry && entry.installable) {
            const isSameFile = isRecorded && record.sha256 === entry.sha256;
            if (!isSameFile && compareVersions(entry.version, app.version) > 0) update = { marketFile: entry.file, version: entry.version };
        }
        const shown = entry || files[0];
        apps.push({
            packageId: app.packageId,
            name: own(app.packageId) ? own(app.packageId).name : record && record.name || app.name || shown && shown.name || app.packageId,
            version: app.version || null,
            installedAt: app.installedAt,
            size: app.size || null,
            icon: shown ? shown.icon : null,
            source: repo ? 'github' : entry || files.length ? 'market' : 'file',
            repo,
            // For a list of apps that is installed again later. Of several files the first one that can be installed.
            marketFile: repo ? null : (entry || files.filter(item => item.installable)[0] || { file: null }).file,
            isRemovable: app.isRemovable,
            update
        });
    });
    return apps.sort((a, b) => Number(Boolean(b.update)) - Number(Boolean(a.update)) || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}

/** Rejects when the answer takes too long. The work goes on, so its result can be ready the next time. */
function within(promise, milliseconds, description) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(description)), milliseconds);
        promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
    });
}

module.exports = { within, parseAppList, readAppList, describeApps, compareVersions, OWN_APPS };
