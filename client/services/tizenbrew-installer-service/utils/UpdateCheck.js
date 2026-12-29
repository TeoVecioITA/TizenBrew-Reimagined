"use strict";

const { compareVersions } = require('./TvApps.js');
const { findAsset } = require('./SelfUpdate.js');

const HOUR = 60 * 60 * 1000;
const MAX_NOTES = 20000;

/**
 * Asks GitHub for the newest release of this program. Nothing is downloaded here.
 * @param {Function} options.request
 * @param {string} [options.assetName] The file of a release that this computer needs.
 * @param {string} [options.api] Only for tests.
 */
function createUpdateCheck(options) {
    const now = options.now || Date.now;
    const { request, repo, version, log } = options;
    const api = options.api || 'https://api.github.com';
    const downloads = `${options.api || 'https://github.com'}/${repo}/releases/download/`;
    let checkedAt = null;
    let nextCheck = 0;
    let latest = null;
    let asset = null;
    let notes = '';
    let failed = false;
    let pending = null;

    const isNewer = () => Boolean(latest) && compareVersions(latest, version) > 0;
    const getUpdate = () => isNewer() ? { version: latest.replace(/^v/i, ''), asset } : null;

    function getState() {
        return {
            version,
            checkedAt: checkedAt && new Date(checkedAt).toISOString(),
            failed,
            // Built here, so that an answer cannot lead anywhere else.
            update: isNewer() ? { version: latest.replace(/^v/i, ''), url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(latest)}`, notes } : null
        };
    }

    async function fetchLatest() {
        try {
            const response = await request(`${api}/repos/${repo}/releases/latest`, 15000, 1024 * 1024);
            // 404 means that there is no release yet.
            if (!response.ok && response.status !== 404) throw Object.assign(new Error(`HTTP ${response.status}`), { hasAnswer: true });
            const release = response.ok ? await response.json() : null;
            const tag = release && typeof release.tag_name === 'string' ? release.tag_name : '';
            latest = /^v?\d+(?:\.\d+){0,3}$/i.test(tag) ? tag : null;
            notes = latest && typeof release.body === 'string' ? release.body.slice(0, MAX_NOTES) : '';
            asset = latest && findAsset(release, options.assetName, downloads);
            checkedAt = now();
            failed = false;
            nextCheck = now() + 6 * HOUR;
        } catch (error) {
            // Repeated until the computer is online, but only written down once.
            if (!failed) log('WARNING', `The check for a new version failed: ${error.message}`);
            failed = true;
            nextCheck = now() + (error.hasAnswer ? HOUR / 6 : HOUR / 180);
        }
    }

    /** `force` is for the button of the user. It still waits a minute between two requests. */
    async function check(force) {
        if (!pending && (now() >= nextCheck || force && !(now() - checkedAt < HOUR / 60))) {
            pending = fetchLatest().then(() => { pending = null; });
        }
        if (pending) await pending;
        return getState();
    }

    return { check, getState, getUpdate };
}

module.exports = { createUpdateCheck };
