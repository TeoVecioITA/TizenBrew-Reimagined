"use strict";

const { toText } = require('./Library.js');

const MAX_ITEMS = 50;
// After these the next app would fail as well.
const PAUSE_REASONS = {
    TV_CONNECTION_LOST: 'connection',
    TV_NOT_CONNECTED: 'connection',
    NETWORK_OFFLINE: 'network',
    TV_STORAGE_FULL: 'storage'
};

/**
 * Installs marketplace apps, files of this computer and apps from GitHub one after another. A refused app does not stop the others.
 * @param {Function} options.start Called with the file to install. Its result comes back through jobFinished.
 * @param {Function} options.isBusy Whether another job is running. The queue goes on when that one is finished.
 * @param {Function} options.isConnected
 * @param {Function} [options.current] The app that is being installed without the queue, as { file, label }.
 * @param {Function} options.onUpdate Called with the state after every change.
 */
function createInstallQueue(options) {
    let items = [];
    let paused = null;
    let nextId = 1;

    // What the queue calls a file: its name in the marketplace, the ID of a file from this computer, or a repository.
    const fileOf = job => job.marketFile || job.uploadId || job.repo;
    const isOpen = item => item.state === 'waiting' || item.state === 'running';
    const getState = () => ({ paused, items: items.map(item => Object.assign({}, item)) });
    const publish = () => options.onUpdate(getState());

    function next() {
        const waiting = items.filter(item => item.state === 'waiting');
        if (!waiting.length) paused = null;
        if (paused || !waiting.length || options.isBusy()) return;
        if (!options.isConnected()) {
            paused = 'connection';
            return;
        }
        waiting[0].state = 'running';
        waiting[0].error = null;
        options.start(waiting[0].file);
    }

    function add(files) {
        const requested = (Array.isArray(files) ? files : [])
            .filter(entry => entry && typeof entry.file === 'string' && entry.file)
            .map(entry => ({ file: entry.file.slice(0, 200), label: toText(entry.label, 160) || entry.file.slice(0, 160) }));
        // A new list starts without the results of the previous one.
        if (!items.some(isOpen) && !requested.some(entry => items.some(item => item.file === entry.file))) items = [];
        // It becomes the first of the list, so that the user sees all of them together.
        const current = options.current && options.current();
        if (requested.length && current && !items.some(item => item.state === 'running')) {
            items = items.filter(item => item.file !== current.file);
            items.unshift({ id: nextId++, file: current.file, label: current.label, state: 'running', error: null });
        }
        requested.forEach(entry => {
            const existing = items.filter(item => item.file === entry.file)[0];
            if (existing && isOpen(existing)) return;
            if (existing) Object.assign(existing, { state: 'waiting', error: null });
            else if (items.length < MAX_ITEMS) items.push({ id: nextId++, file: entry.file, label: entry.label, state: 'waiting', error: null });
        });
        next();
        publish();
    }

    /** Has to be called after every job, also after those that were not started from here. */
    function jobFinished(job) {
        const item = items.filter(entry => entry.state === 'running')[0]
            || job.kind !== 'remove' && items.filter(entry => entry.file === fileOf(job) && entry.state !== 'done')[0];
        const { result } = job;
        if (item && item.file === fileOf(job)) {
            if (!result) {
                // The user has to sign in to Samsung first.
                item.state = 'waiting';
                paused = 'sign-in';
            } else {
                item.state = result.ok ? 'done' : 'failed';
                item.error = result.ok ? null : { code: result.error.code };
                if (!result.ok && Object.prototype.hasOwnProperty.call(PAUSE_REASONS, result.error.code)) paused = PAUSE_REASONS[result.error.code];
            }
        }
        if (result && result.ok && paused === 'sign-in') paused = null;
        next();
        if (items.length) publish();
    }

    function resume() {
        paused = null;
        next();
        publish();
    }

    // The app that is being installed cannot be stopped any more.
    function remove(id) {
        items = items.filter(item => item.state === 'running' || id !== undefined && item.id !== id);
        next();
        publish();
    }

    /** Whether it is installing or about to go on by itself. */
    const isActive = () => items.some(item => item.state === 'running') || !paused && items.some(item => item.state === 'waiting');

    return { add, resume, remove, jobFinished, getState, isActive };
}

module.exports = { createInstallQueue };
