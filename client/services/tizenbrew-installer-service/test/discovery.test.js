"use strict";

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const net = require('net');
const { getNetwork, listAdapters, listNeighbours, localAddressFor, isIpv4 } = require('../utils/NetworkInfo.js');
const { createTvDiscovery, describeTv } = require('../utils/TvDiscovery.js');
const { createFakeTvInfo } = require('./fakeTvInfo.js');
const { setUp, until } = require('./serviceHarness.js');
const { Events } = require('../utils/wsCommunication.js');

const PC = '192.168.1.20';
const entry = (address, more) => Object.assign({ address, netmask: '255.255.255.0', family: 'IPv4', mac: 'aa:bb:cc:dd:ee:ff', internal: false }, more);
const network = (interfaces, routes) => getNetwork({ interfaces: () => interfaces, localAddressFor: async target => routes(target) });

test('lists the adapters that count and recognises virtual ones', () => {
    const adapters = listAdapters({
        'Wi-Fi': [entry(PC), entry('fe80::1', { family: 'IPv6' })],
        'Ethernet 2': [entry('192.168.56.1', { mac: '0a:00:27:00:00:05' })],
        'vEthernet (WSL)': [entry('172.20.0.1', { mac: '00:15:5d:00:00:01' })],
        'Ethernet': [entry('10.0.0.5', { family: 4 })],
        'NordLynx': [entry('10.5.0.2')],
        'Wi-Fi 3': [entry('169.254.3.4')],
        'Loopback': [entry('127.0.0.1', { internal: true })]
    });
    assert.deepStrictEqual(adapters.map(adapter => [adapter.name, adapter.kind]), [
        ['Wi-Fi', 'wifi'], ['Ethernet 2', 'virtual'], ['vEthernet (WSL)', 'virtual'], ['Ethernet', 'ethernet'], ['NordLynx', 'virtual']
    ]);
});

test('recommends the adapter the system really uses', async () => {
    const two = { 'Wi-Fi': [entry(PC)], 'Wi-Fi 2': [entry('192.168.1.21')] };
    assert.strictEqual((await network(two, () => '192.168.1.21')).recommended, '192.168.1.21');
    // A VPN owns the default route, but the home network is still reached through one of the cards.
    const vpn = Object.assign({ 'NordLynx': [entry('10.5.0.2')] }, two);
    assert.strictEqual((await network(vpn, target => target === '192.0.2.1' ? '10.5.0.2' : '192.168.1.21')).recommended, '192.168.1.21');
    assert.strictEqual((await network(two, () => null)).recommended, PC);
    assert.strictEqual((await network({ 'NordLynx': [entry('10.5.0.2')] }, () => '10.5.0.2')).recommended, '10.5.0.2');
    assert.deepStrictEqual(await network({}, () => null), { adapters: [], recommended: null });
});

test('only probes the network of the adapter and at most 253 addresses', () => {
    const all = listNeighbours(entry(PC));
    assert.strictEqual(all.length, 253);
    assert.strictEqual(all[0], '192.168.1.1');
    assert.strictEqual(all[252], '192.168.1.254');
    assert.ok(all.indexOf(PC) === -1);
    const large = listNeighbours(entry('10.1.2.3', { netmask: '255.0.0.0' }));
    assert.strictEqual(large.length, 253);
    assert.ok(large.every(address => address.startsWith('10.1.2.')));
    assert.deepStrictEqual(listNeighbours(entry('192.168.1.18', { netmask: '255.255.255.248' })), ['192.168.1.17', '192.168.1.19', '192.168.1.20', '192.168.1.21', '192.168.1.22']);
    assert.deepStrictEqual(listNeighbours(entry('10.0.0.1', { netmask: '255.255.255.255' })), []);
});

test('finds the own address towards another device', async () => {
    assert.strictEqual(await localAddressFor('127.0.0.1'), '127.0.0.1');
    assert.strictEqual(await localAddressFor('not an address'), null);
    assert.ok(isIpv4('192.168.1.1') && !isIpv4('192.168.1.256') && !isIpv4('1.2.3') && !isIpv4('1.2.3.4.') && !isIpv4(null));
});

test('tells what is missing on the TV', () => {
    const state = (mode, host, isOpen) => describeTv('192.168.1.30', { type: 'Samsung SmartTV', developerMode: mode, developerIP: host }, isOpen, PC).state;
    assert.strictEqual(state('0', '0.0.0.0', false), 'developer-off');
    assert.strictEqual(state('1', PC, false), 'restart');
    assert.strictEqual(state('1', PC, true), 'ready');
    assert.strictEqual(state('1', '20.1.168.192', true), 'ready');
    // The port is open, but the TV closes connections from any other computer.
    assert.strictEqual(state('1', '192.168.1.99', true), 'wrong-host');
    assert.strictEqual(state('1', '127.0.0.1', false), 'wrong-host');
    assert.strictEqual(state(undefined, undefined, false), 'unknown');
    assert.strictEqual(describeTv('192.168.1.30', null, true, PC).state, 'ready');
    assert.strictEqual(describeTv('192.168.1.31', { type: 'Printer' }, false, PC), null);
    assert.strictEqual(describeTv('192.168.1.31', null, false, PC), null);
    const odd = describeTv('192.168.1.30', { type: 'Samsung SmartTV', name: `a\u202e\n${'b'.repeat(200)}`, id: {}, developerMode: '1', developerIP: '<b>' }, true, PC);
    assert.ok(odd.name.length <= 80 && !/[\u202e\n]/.test(odd.name));
    assert.strictEqual(odd.id, null);
    assert.strictEqual(odd.hostIp, null);
});

// One TV on 127.0.0.1 whose ADB port can be opened and closed.
async function setUpTv(t, options) {
    const info = createFakeTvInfo({ developerIP: '127.0.0.1' });
    const apiPort = await info.listen();
    let server = null;
    const reserved = net.createServer();
    const adbPort = await new Promise(resolve => reserved.listen(0, '127.0.0.1', () => resolve(reserved.address().port)));
    await new Promise(resolve => reserved.close(resolve));
    const tv = {
        info,
        paused: false,
        updates: [],
        openPort: () => new Promise(resolve => { server = net.createServer(socket => socket.on('error', () => { })).listen(adbPort, '127.0.0.1', resolve); }),
        closePort: () => new Promise(resolve => server ? server.close(resolve) : resolve())
    };
    tv.discovery = createTvDiscovery(Object.assign({
        adbPort, apiPort, hosts: ['127.0.0.1'], log: () => { }, isPaused: () => tv.paused,
        getNetwork: async () => ({ adapters: [], recommended: null }),
        onUpdate: state => tv.updates.push(state), checkIntervalMs: 20, scanIntervalMs: 60
    }, options));
    tv.state = () => (tv.discovery.getState().tvs[0] || {}).state;
    t.after(async () => {
        tv.discovery.stop();
        await tv.closePort();
        await info.close().catch(() => { });
    });
    return tv;
}

test('follows a TV from developer mode to its restart', async t => {
    const tv = await setUpTv(t);
    tv.discovery.start();
    await until(() => tv.state() === 'developer-off', 'the TV');
    tv.info.device.developerMode = '1';
    tv.info.device.developerIP = '192.168.1.99';
    await until(() => tv.state() === 'wrong-host', 'the wrong address');
    assert.strictEqual(tv.discovery.getState().tvs[0].hostIp, '192.168.1.99');
    assert.strictEqual(tv.discovery.getState().tvs[0].localAddress, '127.0.0.1');
    tv.info.device.developerIP = '127.0.0.1';
    await until(() => tv.state() === 'restart', 'the restart hint');
    await tv.info.close();
    await until(() => tv.state() === 'offline', 'the restart');
    await tv.openPort();
    await until(() => tv.state() === 'ready', 'the TV after its restart');
    assert.strictEqual(tv.discovery.getState().tvs[0].name, '[TV] Fake');
    const texts = tv.updates.map(update => JSON.stringify(update));
    assert.ok(texts.every((text, index) => text !== texts[index - 1]), 'an update without a change was sent');
});

test('does not probe while paused, after stopping or after the time limit', async t => {
    const tv = await setUpTv(t);
    let requests = 0;
    const counter = http.createServer((_, res) => { requests += 1; res.end('{}'); });
    const port = await new Promise(resolve => counter.listen(0, '127.0.0.1', () => resolve(counter.address().port)));
    t.after(() => counter.close());
    const rest = () => new Promise(resolve => setTimeout(resolve, 150));
    const discovery = createTvDiscovery({
        adbPort: port, apiPort: port, hosts: ['127.0.0.1'], log: () => { }, isPaused: () => tv.paused, onUpdate: () => { },
        getNetwork: async () => ({ adapters: [], recommended: null }), checkIntervalMs: 10, scanIntervalMs: 30, stopAfterMs: 400
    });
    t.after(() => discovery.stop());
    tv.paused = true;
    discovery.start();
    await rest();
    assert.strictEqual(requests, 0);
    tv.paused = false;
    await until(() => requests > 0, 'the first probe');
    await until(() => discovery.getState().status === 'stopped', 'the time limit');
    const total = requests;
    await rest();
    assert.strictEqual(requests, total);
    discovery.start();
    await until(() => requests > total, 'a new search');
    discovery.stop();
    await rest();
    const stopped = requests;
    await rest();
    assert.strictEqual(requests, stopped);
});

test('ignores devices that answer slowly, too much or with a redirect', async t => {
    let followed = false;
    const answers = {
        '127.0.0.2': (_, res) => res.write('{'),
        '127.0.0.3': (_, res) => res.end(JSON.stringify({ device: { type: 'Samsung SmartTV', name: 'x'.repeat(100000) } })),
        '127.0.0.4': (req, res) => {
            if (req.url === '/elsewhere') followed = true;
            res.writeHead(302, { location: '/elsewhere' }).end();
        }
    };
    if (process.platform === 'darwin') return t.skip('macOS has one loopback address');
    const servers = Object.keys(answers).map(host => ({ host, server: http.createServer(answers[host]) }));
    const port = await new Promise(resolve => servers[0].server.listen(0, servers[0].host, () => resolve(servers[0].server.address().port)));
    for (const { host, server } of servers.slice(1)) await new Promise(resolve => server.listen(port, host, resolve));
    t.after(() => servers.forEach(({ server }) => { server.closeAllConnections(); server.close(); }));
    const discovery = createTvDiscovery({
        adbPort: 1, apiPort: port, hosts: Object.keys(answers), log: () => { }, isPaused: () => false, onUpdate: () => { },
        getNetwork: async () => ({ adapters: [], recommended: null }), infoTimeoutMs: 200, portTimeoutMs: 100
    });
    t.after(() => discovery.stop());
    discovery.start();
    await until(() => discovery.getState().rounds === 1, 'the first round');
    assert.deepStrictEqual(discovery.getState().tvs, []);
    assert.strictEqual(followed, false);
});

test('the service searches only for a page that asked, and the TV it finds can be connected', async t => {
    const info = createFakeTvInfo({ developerMode: '1', developerIP: '127.0.0.1' });
    const apiPort = await info.listen();
    t.after(() => info.close());
    const { client } = await setUp(t, {}, { TBI_SCAN_HOSTS: '127.0.0.1', TBI_TV_API_PORT: String(apiPort) });
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.ok(!client.events.some(event => event.type === Events.DiscoverTVs));
    client.send(Events.DiscoverTVs, { active: true });
    let state;
    do state = await client.next(Events.DiscoverTVs); while (!state.tvs.length);
    assert.strictEqual(state.tvs[0].state, 'ready');
    assert.ok(Array.isArray(state.network.adapters));
    assert.deepStrictEqual(await client.connect(state.tvs[0].ip), { success: true });
    client.send(Events.DiscoverTVs, { active: false });
});
