"use strict";

const { createHash } = require('crypto');
const fs = require('fs');
const { join } = require('path');
const { isValidPackageId } = require('./InstallerError.js');

const MAX_PER_APP = 3;
const MAX_FILE = 150 * 1024 * 1024;
const MAX_TOTAL = 1024 * 1024 * 1024;

/**
 * Keeps the packages that were installed, so that an app can go back when a new version does not work.
 * @param {string} options.directory
 */
function createVersions(options) {
    const { directory, log } = options;
    const indexFile = join(directory, 'versions.json');
    const limits = Object.assign({ perApp: MAX_PER_APP, file: MAX_FILE, total: MAX_TOTAL }, options.limits);

    // The newest first.
    function read() {
        let list = [];
        try { list = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch (_) { }
        return (Array.isArray(list) ? list : []).filter(entry => entry && isValidPackageId(entry.packageId) && /^[0-9a-f]{64}$/.test(entry.sha256) && entry.size > 0);
    }

    const fileOf = entry => join(directory, `${entry.sha256}.package`);

    function write(list) {
        const temporary = `${indexFile}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify(list, null, 2));
        fs.renameSync(temporary, indexFile);
    }

    function add(app, buffer) {
        if (buffer.length > limits.file || !isValidPackageId(app.packageId)) return;
        const sha256 = createHash('sha256').update(buffer).digest('hex');
        const entry = Object.assign({}, app, { sha256, size: buffer.length, savedAt: new Date().toISOString() });
        try {
            if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true });
            fs.writeFileSync(fileOf(entry), buffer);
            const count = {};
            let total = 0;
            const before = read();
            const kept = [entry].concat(before.filter(other => other.sha256 !== sha256 || other.packageId !== app.packageId)).filter(item => {
                count[item.packageId] = (count[item.packageId] || 0) + 1;
                if (count[item.packageId] > limits.perApp || total + item.size > limits.total) return false;
                total += item.size;
                return true;
            });
            write(kept);
            before.filter(item => !kept.some(other => other.sha256 === item.sha256)).forEach(item => { try { fs.unlinkSync(fileOf(item)); } catch (_) { } });
        } catch (error) {
            log('WARNING', `The package of ${app.packageId} was not kept: ${error.message}`);
        }
    }

    const list = packageId => read().filter(entry => entry.packageId === packageId && fs.existsSync(fileOf(entry)));

    /** Returns { entry, buffer }, or null when the file is gone or was changed. */
    function load(packageId, sha256) {
        const entry = list(packageId).filter(item => item.sha256 === sha256)[0];
        if (!entry) return null;
        const buffer = fs.readFileSync(fileOf(entry));
        return createHash('sha256').update(buffer).digest('hex') === sha256 ? { entry, buffer } : null;
    }

    return { add, list, load };
}

module.exports = { createVersions };
