"use strict";

const { compareVersions } = require('./TvApps.js');

const HOUR = 60 * 60 * 1000;

/** Asks GitHub for the newest release of this program. Nothing is downloaded: the user gets the page of the release. */
function createUpdateCheck(options) {
    const now = options.now || Date.now;
    const { request, repo, version, log } = options;
    let checkedAt = null;
    let nextCheck = 0;
    let latest = null;
    let failed = false;
    let pending = null;

    function getState() {
        const isNewer = latest && compareVersions(latest, version) > 0;
        return {
            version,
            checkedAt: checkedAt && new Date(checkedAt).toISOString(),
            failed,
            // Built here, so that an answer cannot lead anywhere else.
            update: isNewer ? { version: latest.replace(/^v/i, ''), url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(latest)}` } : null
        };
    }

    async function fetchLatest() {
        try {
            const response = await request(`https://api.github.com/repos/${repo}/releases/latest`, 15000, 1024 * 1024);
            // 404 means that there is no release yet.
            if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
            const release = response.ok ? await response.json() : null;
            const tag = release && typeof release.tag_name === 'string' ? release.tag_name : '';
            latest = /^v?\d+(?:\.\d+){0,3}$/i.test(tag) ? tag : null;
            checkedAt = now();
            failed = false;
            nextCheck = now() + 6 * HOUR;
        } catch (error) {
            failed = true;
            nextCheck = now() + HOUR / 6;
            log('WARNING', `The check for a new version failed: ${error.message}`);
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

    return { check, getState };
}

module.exports = { createUpdateCheck };
