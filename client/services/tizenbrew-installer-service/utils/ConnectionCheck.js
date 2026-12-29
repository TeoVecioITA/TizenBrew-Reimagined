"use strict";

const { isIpv4 } = require('./NetworkInfo.js');

/**
 * Follows the way from this computer to the TV and tells where it ends. A step after the first problem is 'unknown',
 * because nothing can be said about it.
 * @param {string|null} ip The address of the TV.
 * @param {Function} options.getNetwork, options.localAddressFor, options.readInfo, options.isPortOpen
 * @param {Function} options.isConnected Whether the installer is connected to this address right now.
 */
async function checkConnection(ip, options) {
    const network = await options.getNetwork();
    const address = isIpv4(ip) && await options.localAddressFor(ip) || network.recommended;
    const result = { ip: ip || null, address, hostIp: null, name: null, steps: [], problem: null };
    const add = (id, state, detail) => {
        result.steps.push({ id, state: result.problem ? 'unknown' : state });
        if (state === 'failed' && !result.problem) result.problem = detail || id;
    };

    add('network', network.adapters.length ? 'ok' : 'failed');
    const isOnline = Boolean(ip) && network.adapters.length > 0;
    const isUsed = isOnline && options.isConnected(ip);
    // A TV takes one computer at a time, so its port may look closed while this one is using it.
    const [info, isOpen] = isOnline ? await Promise.all([options.readInfo(ip), isUsed || options.isPortOpen(ip)]) : [null, false];
    const mode = info && info.developerMode !== undefined ? String(info.developerMode) : null;
    const hostIp = info && isIpv4(info.developerIP) ? info.developerIP : null;
    // On TVs with a right-to-left language the address is entered backwards.
    const isThisComputer = !hostIp || !address || hostIp === address || hostIp.split('.').reverse().join('.') === address;
    result.name = info && typeof info.name === 'string' ? info.name.slice(0, 80) : null;
    if (hostIp && !isThisComputer) result.hostIp = hostIp;

    add('tv', info || isOpen ? 'ok' : 'failed', ip ? 'tv' : 'no-address');
    add('developer', mode === '1' || isOpen ? 'ok' : mode === '0' ? 'failed' : 'unknown');
    add('host', isUsed || isThisComputer && mode === '1' ? 'ok' : mode === '1' ? 'failed' : 'unknown');
    add('port', isOpen ? 'ok' : 'failed');
    return result;
}

module.exports = { checkConnection };
