"use strict";

const { toText } = require('./Library.js');

// Every app of a long list on several TVs.
const MAX_ITEMS = 1000;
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
 * @param {Function} [options.currentTv] The ID of the connected TV.
 * @param {Function} [options.switchTo] Connects another TV by its ID, for apps that go to several TVs.
 * @param {Object[]} [options.saved] What was left when the program ended, from `save`.
 * @param {Function} [options.save] Called with the apps that are still open.
 * @param {Function} options.onUpdate Called with the state after every change.
 */
function createInstallQueue(options) {
    let items = [];
    let paused = null;
    let nextId = 1;
    let isSwitching = false;
    let savedText = '[]';

    // What the queue calls a file: its name in the marketplace, the ID of a file from this computer, or a repository.
    const fileOf = job => job.marketFile || job.uploadId || job.repo;
    const isOpen = item => item.state === 'waiting' || item.state === 'running';
    const getState = () => ({ paused, items: items.map(item => Object.assign({}, item)) });
    const currentTv = () => options.currentTv && options.currentTv() || null;
    // An app without a TV goes to the connected one.
    const tvOf = item => item.tv ? item.tv.id : currentTv();
    const isSame = (item, entry) => item.file === entry.file && tvOf(item) === tvOf(entry);

    // Files of this computer are only in memory, so they cannot go on later.
    function publish() {
        options.onUpdate(getState());
        if (!options.save) return;
        const open = items.filter(item => isOpen(item) && item.file.indexOf('upload:') !== 0).map(({ file, label, tv, home }) => ({ file, label, tv, home }));
        const text = JSON.stringify(open);
        if (text === savedText) return;
        savedText = text;
        options.save(open);
    }

    function restore(saved) {
        items = readRequest(saved, entry => entry.tv).slice(0, MAX_ITEMS).map(entry => Object.assign({ id: nextId++, state: 'waiting', error: null }, entry));
        if (!items.length) return;
        savedText = JSON.stringify(saved);
        paused = 'restart';
    }

    function readRequest(files, readTv) {
        return (Array.isArray(files) ? files : [])
            .filter(entry => entry && typeof entry.file === 'string' && entry.file)
            .map(entry => {
                const tv = readTv(entry);
                return {
                    file: entry.file.slice(0, 200), label: toText(entry.label, 160) || entry.file.slice(0, 160),
                    tv: tv && typeof tv.id === 'string' ? { id: tv.id, name: toText(tv.name, 80) } : null,
                    // The TV that was connected at that time. It must not end up on another one, only because that is connected first.
                    home: typeof entry.home === 'string' ? entry.home : null
                };
            });
    }

    function changeTv(tv) {
        isSwitching = true;
        const finish = error => {
            isSwitching = false;
            if (error) items.forEach(item => {
                if (item.state !== 'waiting' || !item.tv || item.tv.id !== tv.id) return;
                item.state = 'failed';
                item.error = { code: error.installerCode || 'TV_TIMEOUT' };
            });
            next();
            publish();
        };
        options.switchTo(tv.id).then(() => finish(), finish);
    }

    function next() {
        const waiting = items.filter(item => item.state === 'waiting');
        if (!waiting.length) paused = null;
        if (paused || !waiting.length || isSwitching || options.isBusy()) return;
        const { tv } = waiting[0];
        if (tv && options.switchTo && options.currentTv() !== tv.id) {
            changeTv(tv);
            return;
        }
        if (!options.isConnected()) {
            paused = 'connection';
            return;
        }
        waiting[0].state = 'running';
        waiting[0].error = null;
        options.start(waiting[0].file);
    }

    /** @param {Object[]} [tvs] For several TVs: { id, name } of each. All apps go to the first one, then to the next. */
    function add(files, tvs) {
        const requested = (Array.isArray(tvs) && tvs.length ? tvs : [null]).reduce((list, tv) => list.concat(readRequest(files, () => tv)), []);
        // A new list starts without the results of the previous one.
        if (!items.some(isOpen) && !requested.some(entry => items.some(item => isSame(item, entry)))) items = [];
        // It becomes the first of the list, so that the user sees all of them together.
        const current = options.current && options.current();
        if (requested.length && current && !items.some(item => item.state === 'running')) {
            items = items.filter(item => item.file !== current.file || tvOf(item) !== currentTv());
            items.unshift({ id: nextId++, file: current.file, label: current.label, tv: null, home: currentTv(), state: 'running', error: null });
        }
        requested.forEach(entry => {
            const existing = items.filter(item => isSame(item, entry))[0];
            if (existing && isOpen(existing)) return;
            if (existing) Object.assign(existing, { state: 'waiting', error: null });
            else if (items.length < MAX_ITEMS) items.push({ id: nextId++, file: entry.file, label: entry.label, tv: entry.tv, home: currentTv(), state: 'waiting', error: null });
        });
        next();
        publish();
    }

    /** Has to be called after every job, also after those that were not started from here. */
    function jobFinished(job) {
        const item = items.filter(entry => entry.state === 'running')[0]
            || job.kind !== 'remove' && items.filter(entry => entry.file === fileOf(job) && entry.state !== 'done' && tvOf(entry) === currentTv())[0];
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

    /** A TV was connected. What the end of the program interrupted goes on by itself, if it is the same TV. */
    function connected() {
        const first = items.filter(item => item.state === 'waiting')[0];
        const wanted = first && (first.tv ? first.tv.id : first.home);
        if (paused === 'restart' && (!wanted || wanted === currentTv())) resume();
    }

    // The app that is being installed cannot be stopped any more.
    function remove(id) {
        items = items.filter(item => item.state === 'running' || id !== undefined && item.id !== id);
        next();
        publish();
    }

    /** Whether it is installing or about to go on by itself. */
    const isActive = () => isSwitching || items.some(item => item.state === 'running') || !paused && items.some(item => item.state === 'waiting');

    restore(options.saved);

    return { add, resume, connected, remove, jobFinished, getState, isActive };
}

module.exports = { createInstallQueue };
