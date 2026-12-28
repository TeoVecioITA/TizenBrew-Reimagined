"use strict";

const { isIpv4 } = require('./NetworkInfo.js');

// TizenBrew connects to the TV it runs on, so in the end the TV has to accept its own address again.
// On TVs with a right-to-left language the address is entered backwards.
const OWN_ADDRESSES = ['127.0.0.1', '1.0.0.127'];

/** @param {Object|null} info What the TV says about itself. @param {boolean} isConnected Whether this computer is still connected. */
function describeSetup(info, isConnected) {
    if (!info) return 'offline';
    const mode = info.developerMode === undefined ? null : String(info.developerMode);
    if (mode === '0') return 'developer-off';
    if (mode !== '1' || !isIpv4(info.developerIP)) return 'unknown';
    if (OWN_ADDRESSES.indexOf(info.developerIP) === -1) return 'host-pc';
    // The TV only uses the new address after a restart, which also ends the connection.
    return isConnected ? 'restart' : 'done';
}

/** Follows the last steps on the TV after TizenBrew was installed. */
function createFinalCheck(options) {
    const settings = Object.assign({ intervalMs: 4000, stopAfterMs: 60 * 60 * 1000 }, options);
    let state = { active: false, state: null, ip: null };
    let run = null;

    function set(change) {
        const next = Object.assign({}, state, change);
        if (JSON.stringify(next) === JSON.stringify(state)) return;
        state = next;
        settings.onUpdate(state);
    }

    async function check(current) {
        const info = await settings.readInfo(current.ip);
        if (run !== current) return;
        const found = describeSetup(info, settings.isConnected(current.ip));
        // One missed answer says nothing.
        current.misses = found === 'offline' ? current.misses + 1 : 0;
        if (found !== 'offline' || current.misses > 1) set({ state: found });
        if (found === 'done' || Date.now() - current.startedAt > settings.stopAfterMs) {
            run = null;
            return;
        }
        current.timer = setTimeout(() => check(current), settings.intervalMs);
    }

    function start(ip) {
        if (run) clearTimeout(run.timer);
        const current = { ip, startedAt: Date.now(), misses: 0, timer: null };
        run = current;
        set({ active: true, state: 'checking', ip });
        check(current);
    }

    function stop() {
        if (run) clearTimeout(run.timer);
        run = null;
        set({ active: false, state: null, ip: null });
    }

    return {
        start, stop,
        getState: () => state,
        // Once the TV has its own address, it refuses this computer on purpose.
        expectsDisconnect: ip => state.active && state.ip === ip && (state.state === 'restart' || state.state === 'done')
    };
}

module.exports = { createFinalCheck, describeSetup };
