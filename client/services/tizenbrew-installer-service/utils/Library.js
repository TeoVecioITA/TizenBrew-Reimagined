"use strict";

const { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } = require('fs');
const { dirname } = require('path');

const MAX_TVS = 20;
const MAX_APPS = 500;

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function toText(value, maxLength) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, maxLength || 80);
}

/**
 * Remembers the TVs that were connected and what was installed on each of them. Holds no certificates or passwords.
 * A TV is known by the ID it reports, because the router may give it another address. Without an ID its address is used.
 */
function createLibrary(options) {
    const file = options.file;
    const log = options.log || (() => { });
    let data = { version: 1, tvs: [], apps: {}, backedUpAt: null };

    try {
        if (existsSync(file)) {
            const stored = JSON.parse(readFileSync(file, 'utf8'));
            data = {
                version: 1,
                tvs: (Array.isArray(stored.tvs) ? stored.tvs : []).filter(tv => isObject(tv) && typeof tv.id === 'string' && typeof tv.ip === 'string'),
                apps: isObject(stored.apps) ? stored.apps : {},
                backedUpAt: typeof stored.backedUpAt === 'string' ? stored.backedUpAt : null
            };
        }
    } catch (error) {
        log('WARNING', `The list of TVs and apps could not be read: ${error.message}`);
        // Kept, because the next change writes a new file.
        try { renameSync(file, `${file}.damaged`); } catch (_) { }
    }

    function save() {
        try {
            if (!existsSync(dirname(dirname(file)))) mkdirSync(dirname(dirname(file)));
            if (!existsSync(dirname(file))) mkdirSync(dirname(file));
            const temporary = `${file}.tmp`;
            writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
            renameSync(temporary, file);
        } catch (error) {
            log('WARNING', `The list of TVs and apps could not be saved: ${error.message}`);
        }
    }

    const findTv = id => data.tvs.filter(tv => tv.id === id)[0] || null;
    const hasApps = id => Object.prototype.hasOwnProperty.call(data.apps, id) && isObject(data.apps[id]);

    /** Adds or updates the TV and returns it. `info` is what the TV says about itself, if anything. */
    function rememberTv(ip, info) {
        const reported = info && toText(info.id);
        const sameAddress = data.tvs.filter(tv => tv.ip === ip)[0];
        // A TV that does not answer this time is most likely the one that had this address before.
        const id = reported || (sameAddress ? sameAddress.id : `ip:${ip}`);
        const provisional = `ip:${ip}`;
        if (reported && id !== provisional && findTv(provisional)) {
            const old = findTv(provisional);
            if (!findTv(id)) old.id = id;
            else data.tvs.splice(data.tvs.indexOf(old), 1);
            if (hasApps(provisional)) data.apps[id] = Object.assign({}, data.apps[provisional], hasApps(id) ? data.apps[id] : {});
            delete data.apps[provisional];
        }
        let tv = findTv(id);
        if (!tv) {
            tv = { id, ip, name: '', label: '', model: '', lastConnected: null };
            data.tvs.push(tv);
        }
        // Another TV had this address earlier: it is somewhere else now.
        data.tvs = data.tvs.filter(other => other === tv || other.ip !== ip);
        tv.ip = ip;
        if (info) {
            tv.name = toText(info.name) || tv.name;
            tv.model = toText(info.modelName) || tv.model;
        }
        tv.lastConnected = new Date().toISOString();
        data.tvs.sort((a, b) => a.lastConnected < b.lastConnected ? 1 : -1);
        data.tvs = data.tvs.slice(0, MAX_TVS);
        save();
        return tv;
    }

    /** Follows a known TV to its new address. Returns whether something changed. */
    function moveTv(id, ip) {
        const tv = id && findTv(id);
        if (!tv || tv.ip === ip) return false;
        tv.ip = ip;
        save();
        return true;
    }

    function setTizen(id, version) {
        const tv = findTv(id);
        if (!tv || tv.tizen === version) return;
        tv.tizen = version;
        save();
    }

    function renameTv(id, label) {
        const tv = findTv(id);
        if (!tv) return false;
        tv.label = toText(label, 40);
        save();
        return true;
    }

    // The apps stay on record: the TV may be connected again.
    function forgetTv(id) {
        const before = data.tvs.length;
        data.tvs = data.tvs.filter(tv => tv.id !== id);
        if (data.tvs.length === before) return false;
        save();
        return true;
    }

    function recordApp(tvId, app) {
        if (!hasApps(tvId)) data.apps[tvId] = {};
        const apps = data.apps[tvId];
        if (!apps[app.packageId] && Object.keys(apps).length >= MAX_APPS) return;
        apps[app.packageId] = Object.assign({}, app, { installedAt: new Date().toISOString() });
        save();
    }

    function removeApp(tvId, packageId) {
        if (!hasApps(tvId) || !data.apps[tvId][packageId]) return;
        delete data.apps[tvId][packageId];
        save();
    }

    return {
        rememberTv, moveTv, setTizen, renameTv, forgetTv, recordApp, removeApp,
        getTvs: () => data.tvs.map(tv => Object.assign({}, tv)),
        getApps: tvId => hasApps(tvId) ? Object.assign({}, data.apps[tvId]) : {},
        getBackedUpAt: () => data.backedUpAt,
        setBackedUpAt: value => {
            data.backedUpAt = value;
            save();
        }
    };
}

module.exports = { createLibrary, toText };
