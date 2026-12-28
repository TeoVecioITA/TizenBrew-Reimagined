"use strict";

const dgram = require('dgram');
const os = require('os');

const VIRTUAL_NAME = /vethernet|virtual|vmware|vbox|hyper-?v|\bwsl\b|docker|^br-|^veth|^virbr|tailscale|zerotier|hamachi|radmin|vpn|wireguard|^wg\d|nordlynx|proton|\btap\b|^tap|^u?tun|bluetooth|loopback/i;
// Hyper-V, VirtualBox (two), VMware (two) and Docker. Windows calls some of these just "Ethernet 2".
const VIRTUAL_MAC = /^(?:00:15:5d|08:00:27|0a:00:27|00:50:56|00:0c:29|02:42)/i;
const WIFI_NAME = /wi-?fi|wlan|wireless|^wl/i;
const ETHERNET_NAME = /ethernet|^eth|^en[ops]/i;
// Reserved for documentation, so it is always reached through the default route.
const OUTSIDE_ADDRESS = '192.0.2.1';

const toNumber = address => address.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
const toAddress = number => [24, 16, 8, 0].map(shift => Math.floor(number / Math.pow(2, shift)) % 256).join('.');
const isPrivate = address => /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);

function isIpv4(value) {
    if (typeof value !== 'string') return false;
    const parts = value.split('.');
    return parts.length === 4 && parts.every(part => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function kindOf(name, mac) {
    if (VIRTUAL_NAME.test(name) || VIRTUAL_MAC.test(mac || '')) return 'virtual';
    if (WIFI_NAME.test(name)) return 'wifi';
    return ETHERNET_NAME.test(name) ? 'ethernet' : 'other';
}

// The IPv4 adapters another device could reach this computer through.
function listAdapters(interfaces) {
    const adapters = [];
    Object.keys(interfaces).forEach(name => (interfaces[name] || []).forEach(entry => {
        if (entry.internal || (entry.family !== 'IPv4' && entry.family !== 4)) return;
        // Windows gives an adapter without a network an address of this kind.
        if (!isIpv4(entry.address) || /^169\.254\./.test(entry.address)) return;
        adapters.push({ name, address: entry.address, netmask: entry.netmask, kind: kindOf(name, entry.mac) });
    }));
    return adapters;
}

// The address of this computer that the system uses towards `target`: the one the other device sees.
// Connecting a UDP socket only looks up the route. Nothing is sent.
function localAddressFor(target) {
    return new Promise(resolve => {
        let socket;
        const finish = address => {
            try { socket.close(); } catch (_) { }
            resolve(isIpv4(address) && address !== '0.0.0.0' ? address : null);
        };
        try {
            socket = dgram.createSocket('udp4');
            socket.on('error', () => finish(null));
            socket.connect(9, target, error => {
                if (error) finish(null);
                else finish(socket.address().address);
            });
        } catch (_) { finish(null); }
    });
}

// The other addresses of the adapter's network, but never more than the 254 around its own address.
function listNeighbours(adapter) {
    const own = toNumber(adapter.address);
    const size = isIpv4(adapter.netmask) ? Math.pow(2, 32) - toNumber(adapter.netmask) : 256;
    const range = Math.min(Math.max(size, 1), 256);
    const first = Math.floor(own / range) * range;
    const neighbours = [];
    for (let number = first + 1; number < first + range - 1; number++) {
        if (number !== own) neighbours.push(toAddress(number));
    }
    return neighbours;
}

/** `recommended` is the address to enter on the TV as Host PC IP. */
async function getNetwork(options) {
    const settings = Object.assign({ interfaces: os.networkInterfaces, localAddressFor }, options);
    const adapters = listAdapters(settings.interfaces());
    const physical = adapters.filter(adapter => adapter.kind !== 'virtual');
    const routed = await settings.localAddressFor(OUTSIDE_ADDRESS);
    let recommended = (physical.length ? physical : adapters).filter(adapter => adapter.address === routed)[0];
    // With a VPN or without internet the default route says nothing about the home network.
    if (!recommended && physical.length) {
        const home = physical.filter(adapter => isPrivate(adapter.address))[0] || physical[0];
        const used = await settings.localAddressFor(listNeighbours(home)[0] || home.address);
        recommended = physical.filter(adapter => adapter.address === used)[0] || home;
    }
    if (!recommended) recommended = adapters[0];
    return { adapters, recommended: recommended ? recommended.address : null };
}

module.exports = { getNetwork, listAdapters, listNeighbours, localAddressFor, isIpv4, isPrivate };
