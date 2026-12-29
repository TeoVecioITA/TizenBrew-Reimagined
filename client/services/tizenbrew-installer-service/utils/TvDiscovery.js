"use strict";

const http = require('http');
const net = require('net');
const { getNetwork, listNeighbours, localAddressFor, isIpv4, isPrivate } = require('./NetworkInfo.js');

const MAX_NETWORKS = 3;
const MAX_INFO_SIZE = 64 * 1024;
const PARALLEL_PROBES = 40;
// A TV disappears while it restarts. It stays in the list for this long.
const KEEP_MISSING_MS = 5 * 60 * 1000;
const MISSES_UNTIL_OFFLINE = 2;
const STATE_ORDER = ['ready', 'restart', 'wrong-host', 'developer-off', 'unknown', 'offline'];

const toText = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, 80) : '';

function isPortOpen(host, port, timeoutMs) {
    return new Promise(resolve => {
        const socket = net.connect({ host, port });
        const finish = isOpen => {
            socket.destroy();
            resolve(isOpen);
        };
        socket.setTimeout(timeoutMs, () => finish(false));
        socket.once('connect', () => finish(true));
        socket.on('error', () => finish(false));
    });
}

// Samsung TVs describe themselves here without a login. Redirects are not followed: any device may answer.
function readTvInfo(host, port, timeoutMs) {
    return new Promise(resolve => {
        let timer = null;
        let request = null;
        const finish = device => {
            clearTimeout(timer);
            request.abort();
            resolve(device);
        };
        request = http.get({ host, port, path: '/api/v2/', agent: false }, response => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', chunk => {
                body += chunk;
                if (body.length > MAX_INFO_SIZE) finish(null);
            });
            response.on('error', () => finish(null));
            response.on('end', () => {
                let device = null;
                try { device = JSON.parse(body).device; } catch (_) { }
                finish(device && typeof device === 'object' ? device : null);
            });
        });
        request.on('error', () => finish(null));
        timer = setTimeout(() => finish(null), timeoutMs);
    });
}

// `state` tells what is still missing before the installer can connect.
function describeTv(ip, device, isOpen, localAddress) {
    const isSamsung = Boolean(device) && (/samsung/i.test(toText(device.type)) || device.developerMode !== undefined);
    if (!isSamsung && !isOpen) return null;
    const info = isSamsung ? device : {};
    const mode = info.developerMode === undefined ? '' : String(info.developerMode);
    const hostIp = isIpv4(info.developerIP) ? info.developerIP : null;
    // On TVs with a right-to-left language the address is entered backwards.
    const isThisComputer = !hostIp || !localAddress || hostIp === localAddress || hostIp.split('.').reverse().join('.') === localAddress;

    let state;
    if (mode === '0' && !isOpen) state = 'developer-off';
    else if (mode === '1' && !isThisComputer) state = 'wrong-host';
    else if (isOpen) state = 'ready';
    else state = mode === '1' ? 'restart' : 'unknown';
    return {
        ip,
        id: toText(info.id) || null,
        name: toText(info.name) || null,
        model: toText(info.modelName) || null,
        state,
        hostIp: state === 'wrong-host' ? hostIp : null,
        localAddress
    };
}

/**
 * Looks for TVs on the networks of this computer while somebody waits for one.
 * @param {Object} options
 * @param {Function} options.onUpdate Called with the state whenever it changed.
 * @param {Function} options.isPaused Nothing is probed while this returns true.
 * @param {Function} options.log Called with (level, message).
 * @param {number} options.adbPort
 * @param {string[]} [options.hosts] For tests: probe these instead of the networks.
 */
function createTvDiscovery(options) {
    const settings = Object.assign({
        apiPort: 8001, hosts: null, getNetwork, localAddressFor,
        portTimeoutMs: 1000, infoTimeoutMs: 2500, checkIntervalMs: 5000,
        scanIntervalMs: 20000, slowScanIntervalMs: 60000, slowAfterMs: 5 * 60 * 1000, stopAfterMs: 45 * 60 * 1000
    }, options);
    const tvs = new Map();
    let network = { adapters: [], recommended: null };
    let networks = [];
    let status = 'idle';
    let rounds = 0;
    let lastIp = null;
    // The current search. Work that belongs to an earlier one stops by itself.
    let run = null;
    let lastUpdate = '';

    function getState() {
        const list = [];
        tvs.forEach(tv => list.push(tv.shown));
        list.sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || (a.ip < b.ip ? -1 : 1));
        return { network, networks, status, rounds, tvs: list };
    }

    function publish() {
        const state = getState();
        const text = JSON.stringify(state);
        if (text === lastUpdate) return;
        lastUpdate = text;
        settings.onUpdate(state);
    }

    async function probe(ip, current) {
        const answers = await Promise.all([
            isPortOpen(ip, settings.adbPort, settings.portTimeoutMs),
            readTvInfo(ip, settings.apiPort, settings.infoTimeoutMs)
        ]);
        const found = answers[0] || answers[1] ? describeTv(ip, answers[1], answers[0], await settings.localAddressFor(ip)) : null;
        if (run !== current) return;
        const known = tvs.get(ip);
        if (found) {
            // The router may give the TV another address after its restart.
            const moved = [];
            tvs.forEach((tv, address) => { if (address !== ip && found.id && tv.shown.id === found.id) moved.push(address); });
            moved.forEach(address => tvs.delete(address));
            // While it starts, the TV may open the port before it describes itself.
            if (known && !found.name) Object.assign(found, { id: known.shown.id, name: known.shown.name, model: known.shown.model });
            tvs.set(ip, { shown: found, misses: 0, seenAt: Date.now() });
        } else if (known) {
            known.misses += 1;
            if (Date.now() - known.seenAt > KEEP_MISSING_MS) tvs.delete(ip);
            else if (known.misses >= MISSES_UNTIL_OFFLINE) known.shown = Object.assign({}, known.shown, { state: 'offline', hostIp: null });
        } else return;
        publish();
    }

    async function probeAll(addresses, current) {
        const queue = addresses.slice();
        const work = async () => {
            while (queue.length && run === current && !settings.isPaused()) await probe(queue.shift(), current);
        };
        const workers = [];
        const count = Math.min(PARALLEL_PROBES, queue.length);
        for (let i = 0; i < count; i++) workers.push(work());
        await Promise.all(workers);
    }

    // Reads the adapters again, because the user may change network meanwhile, and returns the addresses to probe.
    async function refreshNetwork(current) {
        const found = await settings.getNetwork();
        if (run !== current) return [];
        network = found;
        const isRecommended = adapter => adapter.address === found.recommended ? 1 : 0;
        const physical = found.adapters
            .filter(adapter => adapter.kind !== 'virtual' && isPrivate(adapter.address))
            .sort((a, b) => isRecommended(b) - isRecommended(a));
        const own = found.adapters.map(adapter => adapter.address);
        const names = [];
        const addresses = [];
        physical.forEach(adapter => {
            const name = adapter.address.replace(/\d+$/, 'x');
            if (names.indexOf(name) !== -1 || names.length === MAX_NETWORKS) return;
            names.push(name);
            listNeighbours(adapter).forEach(address => { if (own.indexOf(address) === -1) addresses.push(address); });
        });
        networks = names;
        return settings.hosts || addresses;
    }

    // Known TVs and the last one used are checked often, so that a restarted TV shows up quickly.
    function listExpected() {
        const expected = [];
        tvs.forEach((_, ip) => expected.push(ip));
        if (lastIp && expected.indexOf(lastIp) === -1) expected.push(lastIp);
        return expected;
    }

    function wait(ms, current) {
        return new Promise(resolve => {
            const timer = setTimeout(resolve, ms);
            current.wake = () => {
                clearTimeout(timer);
                resolve();
            };
        });
    }

    async function loop(current) {
        while (run === current) {
            const addresses = await refreshNetwork(current);
            if (run !== current) return;
            if (Date.now() - current.startedAt > settings.stopAfterMs) {
                status = 'stopped';
                run = null;
                publish();
                return;
            }
            if (!settings.isPaused()) {
                status = 'scanning';
                publish();
                const expected = listExpected();
                await probeAll(expected.concat(addresses.filter(address => expected.indexOf(address) === -1)), current);
                if (run !== current) return;
                if (!settings.isPaused()) rounds += 1;
            }
            status = 'waiting';
            publish();
            const isSlow = Date.now() - current.startedAt > settings.slowAfterMs;
            const nextScan = Date.now() + (isSlow ? settings.slowScanIntervalMs : settings.scanIntervalMs);
            while (run === current && Date.now() < nextScan) {
                await wait(Math.min(settings.checkIntervalMs, nextScan - Date.now()), current);
                if (run === current && !settings.isPaused()) await probeAll(listExpected(), current);
            }
        }
    }

    function start(preferredIp) {
        if (isIpv4(preferredIp) && (isPrivate(preferredIp) || settings.hosts)) lastIp = preferredIp;
        if (run) return;
        const current = { startedAt: Date.now(), wake: () => { } };
        run = current;
        rounds = 0;
        lastUpdate = '';
        loop(current).catch(error => {
            if (run !== current) return;
            run = null;
            status = 'stopped';
            settings.log('WARNING', `The search for TVs ended: ${error.message}`);
            publish();
        });
    }

    function stop() {
        const current = run;
        run = null;
        status = 'idle';
        if (current) current.wake();
    }

    return { start, stop, getState };
}

module.exports = { createTvDiscovery, describeTv, readTvInfo, isPortOpen };
