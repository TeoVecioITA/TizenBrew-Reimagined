"use strict";

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const forge = require('node-forge');
const WebSocket = require('ws-new');
const { until, createWgt, createConfig, readConfig, writeConfig, requestCertificate, setUp } = require('./serviceHarness.js');
const { createFakeTvInfo } = require('./fakeTvInfo.js');
const { createInstallQueue } = require('../utils/InstallQueue.js');
const { checkConnection } = require('../utils/ConnectionCheck.js');
const { createVersions } = require('../utils/Versions.js');
const { withExpiredCertificate } = require('../utils/SecureConnections.js');
const { createLibrary } = require('../utils/Library.js');
const { Events } = require('../utils/wsCommunication.js');

const APP_ID = 'Testing001';

function makeFolder(t) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-new-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    return folder;
}

async function setUpWithInfo(t, tvOptions, info, env) {
    const page = createFakeTvInfo(Object.assign({ developerMode: '1', developerIP: '127.0.0.1' }, info));
    const apiPort = await page.listen();
    t.after(() => page.close());
    return Object.assign({ page }, await setUp(t, tvOptions, Object.assign({ TBI_TV_API_PORT: apiPort }, env)));
}

test('the connection check names the first step that is wrong', async () => {
    const run = async changes => {
        const settings = Object.assign({ ip: '192.168.1.5', adapters: [{}], info: { developerMode: '1', developerIP: '192.168.1.2', name: 'TV' }, isOpen: true, isConnected: false }, changes);
        const result = await checkConnection(settings.ip, {
            getNetwork: async () => ({ adapters: settings.adapters, recommended: '192.168.1.2' }),
            localAddressFor: async () => '192.168.1.2',
            readInfo: async () => settings.info,
            isPortOpen: async () => settings.isOpen,
            isConnected: () => settings.isConnected
        });
        return [result.problem, result.steps.map(step => step.state[0]).join('')];
    };
    assert.deepStrictEqual(await run({}), [null, 'ooooo']);
    assert.deepStrictEqual(await run({ adapters: [] }), ['network', 'fuuuu']);
    assert.deepStrictEqual(await run({ ip: null }), ['no-address', 'ofuuu']);
    assert.deepStrictEqual(await run({ info: null, isOpen: false }), ['tv', 'ofuuu']);
    assert.deepStrictEqual(await run({ info: { developerMode: '0' }, isOpen: false }), ['developer', 'oofuu']);
    assert.deepStrictEqual(await run({ info: { developerMode: '1', developerIP: '192.168.1.9' }, isOpen: false }), ['host', 'ooofu']);
    assert.deepStrictEqual(await run({ isOpen: false }), ['port', 'oooof']);
    // The port of a TV that is in use looks closed to everybody else.
    assert.deepStrictEqual(await run({ isOpen: false, isConnected: true }), [null, 'ooooo']);
    // The address is entered backwards on TVs with a right-to-left language.
    assert.deepStrictEqual(await run({ info: { developerMode: '1', developerIP: '2.1.168.192' } }), [null, 'ooooo']);
});

test('the queue goes on after the program was started again', () => {
    let stored = [];
    const started = [];
    const open = saved => createInstallQueue({ saved, save: list => { stored = list; }, isBusy: () => false, isConnected: () => true, start: file => started.push(file), onUpdate: () => { } });
    const first = open([]);
    first.add(['a.wgt', 'b.wgt', 'upload:x'].map(file => ({ file, label: file })));
    first.jobFinished({ kind: 'install', marketFile: 'a.wgt', result: { ok: true } });
    assert.deepStrictEqual(stored.map(item => item.file), ['b.wgt']);
    const second = open(stored);
    assert.deepStrictEqual([second.getState().paused, second.isActive()], ['restart', false]);
    second.connected();
    assert.deepStrictEqual([second.getState().paused, started], [null, ['a.wgt', 'b.wgt', 'b.wgt']]);
    second.jobFinished({ kind: 'install', marketFile: 'b.wgt', result: { ok: true } });
    assert.deepStrictEqual(stored, []);
    assert.deepStrictEqual(open([{ file: 7 }, null, 'x']).getState().items, []);
});

test('the queue installs on one TV after the other', async () => {
    let tv = 'one';
    const log = [];
    const queue = createInstallQueue({
        isBusy: () => false, isConnected: () => true, currentTv: () => tv,
        switchTo: async id => { if (id === 'broken') throw Object.assign(new Error('x'), { installerCode: 'TV_TIMEOUT' }); tv = id; },
        start: file => { log.push(`${tv}:${file}`); }, onUpdate: () => { }
    });
    const finish = file => queue.jobFinished({ kind: 'install', marketFile: file, result: { ok: true } });
    queue.add([{ file: 'a' }, { file: 'b' }], [{ id: 'one', name: 'One' }, { id: 'broken' }, { id: 'two' }]);
    finish('a');
    finish('b');
    await until(() => log.length === 3, 'the next TV');
    finish('a');
    finish('b');
    assert.deepStrictEqual(log, ['one:a', 'one:b', 'two:a', 'two:b']);
    assert.deepStrictEqual(queue.getState().items.map(item => `${item.tv.id} ${item.state}`), ['one done', 'one done', 'broken failed', 'broken failed', 'two done', 'two done']);
});

test('the queue keeps the TV that an app was meant for', () => {
    let tv = 'one';
    let stored = [];
    const log = [];
    const open = saved => createInstallQueue({
        saved, save: list => { stored = JSON.parse(JSON.stringify(list)); }, isBusy: () => false, isConnected: () => Boolean(tv), currentTv: () => tv,
        switchTo: async id => { log.push(`switch ${id}`); tv = id; }, start: file => log.push(`${tv}:${file}`), onUpdate: () => { }
    });
    open([]).add([{ file: 'a' }]);
    const targeted = stored;
    tv = 'two';
    const next = open(targeted);
    next.connected();
    assert.deepStrictEqual([next.getState().paused, log], ['restart', ['one:a']]);
    tv = 'one';
    next.connected();
    assert.deepStrictEqual([next.getState().paused, log], [null, ['one:a', 'one:a']]);
    tv = 'two';
    const other = open([{ file: 'b', label: 'b', tv: { id: 'one', name: 'One' }, home: 'one' }]);
    other.connected();
    // The same app, installed by hand on another TV.
    other.jobFinished({ kind: 'install', marketFile: 'b', result: { ok: true } });
    assert.deepStrictEqual([other.getState().paused, other.getState().items[0].state, log.length], ['restart', 'waiting', 2]);
    const large = open([]);
    large.add(Array.from({ length: 50 }, (_, index) => ({ file: `app${index}` })), [{ id: 'two' }, { id: 'three' }, { id: 'four' }]);
    assert.strictEqual(large.getState().items.length, 150);
});

test('keeps the last versions of an app within the limits', t => {
    const versions = createVersions({ directory: path.join(makeFolder(t), 'versions'), log: () => { }, limits: { perApp: 2, total: 25, file: 15 } });
    ['1', '2', '3', '2'].forEach(version => versions.add({ packageId: 'aaaaaaaaaa', version }, Buffer.from(`version ${version}`)));
    assert.deepStrictEqual(versions.list('aaaaaaaaaa').map(entry => entry.version), ['2', '3']);
    const { sha256 } = versions.list('aaaaaaaaaa')[1];
    assert.strictEqual(versions.load('aaaaaaaaaa', sha256).buffer.toString(), 'version 3');
    assert.strictEqual(versions.load('bbbbbbbbbb', sha256), null);
    versions.add({ packageId: 'bbbbbbbbbb', version: '1' }, Buffer.from('another 1'));
    assert.strictEqual(versions.list('aaaaaaaaaa').length, 1);
    versions.add({ packageId: 'cccccccccc', version: '1' }, Buffer.alloc(16));
    assert.deepStrictEqual(versions.list('cccccccccc'), []);
});

test('notes and history are kept', t => {
    const file = path.join(makeFolder(t), 'a', 'library.json');
    const library = createLibrary({ file });
    library.setNote('aaaaaaaaaa', '  Good\u0000 app\nsecond line ');
    library.addHistory({ kind: 'install', name: 'A', ok: true });
    const again = createLibrary({ file });
    assert.deepStrictEqual(again.getNotes(), { aaaaaaaaaa: 'Good  app\nsecond line' });
    assert.strictEqual(again.getHistory()[0].name, 'A');
    again.setNote('aaaaaaaaaa', '');
    assert.deepStrictEqual(createLibrary({ file }).getNotes(), {});
});

function createServerCertificate(name, isExpired, signer) {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const certificate = forge.pki.createCertificate();
    certificate.publicKey = keys.publicKey;
    certificate.serialNumber = '02';
    certificate.validity.notBefore = new Date(Date.now() - 2 * 86400000);
    certificate.validity.notAfter = new Date(Date.now() + (isExpired ? -1 : 1) * 86400000);
    certificate.setSubject([{ name: 'commonName', value: name }]);
    certificate.setIssuer(signer ? signer.certificate.subject.attributes : [{ name: 'commonName', value: name }]);
    certificate.setExtensions(signer ? [{ name: 'subjectAltName', altNames: [{ type: 2, value: name }] }] : [{ name: 'basicConstraints', cA: true }]);
    certificate.sign(signer ? signer.keys.privateKey : keys.privateKey, forge.md.sha256.create());
    return { keys, certificate, key: forge.pki.privateKeyToPem(keys.privateKey), cert: forge.pki.certificateToPem(certificate) };
}

test('only an expired certificate of the one server is accepted', async t => {
    const authority = createServerCertificate('Test CA', false);
    const listen = async (name, isExpired, signer) => {
        const server = https.createServer(createServerCertificate(name, isExpired, signer), (_, response) => response.end('ok'));
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        t.after(() => server.close());
        return server.address().port;
    };
    const get = (port, servername) => new Promise(resolve => {
        https.get({ host: '127.0.0.1', port, servername, ca: authority.cert, agent: false, headers: { Host: servername } }, response => { response.resume(); resolve('ok'); })
            .on('error', () => resolve('refused'));
    });
    const expired = await listen('one.test', true, authority);
    const wrongName = await listen('two.test', true, authority);
    const unknown = await listen('one.test', true, createServerCertificate('Test CA', false));
    const selfSigned = await listen('one.test', true);
    assert.strictEqual(await get(expired, 'one.test'), 'refused');
    await withExpiredCertificate(async () => {
        assert.strictEqual(await get(expired, 'one.test'), 'ok', 'case 0');
        assert.strictEqual(await get(wrongName, 'one.test'), 'refused', 'case 1');
        assert.strictEqual(await get(unknown, 'one.test'), 'refused', 'case 2');
        assert.strictEqual(await get(selfSigned, 'one.test'), 'refused', 'case 2b');
        assert.strictEqual(await get(wrongName, 'two.test'), 'refused', 'case 3');
    }, 'one.test');
    assert.strictEqual(await get(expired, 'one.test'), 'refused');
});

test('goes back to an earlier version, and writes down what happened', async t => {
    const { home, client } = await setUpWithInfo(t, { tizen: '6.0' });
    await client.connect();
    const older = await createWgt(APP_ID);
    client.send(Events.InstallFile, { data: older, label: 'one.wgt' });
    assert.deepStrictEqual((await client.result()).payload.code, undefined);
    client.send(Events.InstallFile, { data: older, label: 'one.wgt' });
    assert.deepStrictEqual((await client.result()).payload.code, undefined);
    client.send(Events.AppVersions, { packageId: 'aaaaaaaaaa' });
    assert.deepStrictEqual((await client.next(Events.AppVersions)).kept, []);
    client.send(Events.AppVersions, { packageId: APP_ID });
    const { kept } = await client.next(Events.AppVersions);
    assert.deepStrictEqual(kept.map(entry => [entry.version, entry.isCurrent]), [['1.0.0', true]]);
    client.send(Events.AppVersions, { action: 'install', packageId: APP_ID, sha256: kept[0].sha256 });
    assert.strictEqual((await client.result()).payload.response, 0);
    client.send(Events.AppVersions, { action: 'install', packageId: APP_ID, sha256: 'unknown' });
    assert.strictEqual((await client.next(Events.Error)).code, 'PACKAGE_INVALID');
    client.send(Events.InstallPackage, { url: path.join(home, 'missing.wgt') });
    assert.strictEqual((await client.result()).payload.code, 'PACKAGE_INVALID');
    client.send(Events.AppLibrary, { action: 'note', packageId: APP_ID, text: 'Mine' });
    const library = await until(() => {
        const found = client.events.filter(event => event.type === Events.AppLibrary).pop();
        return found && found.payload.notes[APP_ID] && found.payload;
    }, 'the note');
    assert.deepStrictEqual(library.history.map(entry => [entry.name, entry.version, entry.ok, entry.code]), [['missing.wgt', null, false, 'PACKAGE_INVALID'], ['Test', '1.0.0', true, null], ['Test', '1.0.0', true, null], ['Test', '1.0.0', true, null]]);
    assert.strictEqual(library.tvs[0].apps[0].packageId, APP_ID);
    const lists = path.join(home, '.tizenbrew-installer', 'lists');
    const list = JSON.parse(fs.readFileSync(path.join(lists, fs.readdirSync(lists)[0]), 'utf8'));
    assert.deepStrictEqual([list.type, list.version, list.apps], ['tizenbrew-apps', 1, [{ name: 'Test', packageId: APP_ID }]]);
});

test('one certificate for all TVs, and a sign-in for a TV that is not in it', async t => {
    const { home, authPort, tv, client } = await setUpWithInfo(t, { tizen: '7.0' });
    await client.connect();
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.deepStrictEqual(readConfig(home).duids, ['FAKEDUID12345']);
    const install = async () => {
        client.events.length = 0;
        client.send(Events.InstallFile, { data: await createWgt(APP_ID), label: 'one.wgt' });
        return (await client.result()).payload.response;
    };
    assert.strictEqual(await install(), 0);
    const profile = '/home/owner/share/tmp/sdk_tools/device-profile.xml';
    assert.strictEqual(tv.files[profile].toString(), '<profile/>');
    // The certificate is for another TV.
    writeConfig(home, Object.assign(readConfig(home), { duids: ['OTHER'] }));
    assert.strictEqual(await install(), 2);
    // Certificates of an earlier version do not tell for which TVs they are.
    const { duids, ...old } = readConfig(home);
    assert.ok(duids);
    writeConfig(home, old);
    assert.strictEqual(await install(), 0);
});

test('tells when an app disappeared from the TV or this computer has another address', async t => {
    const { home, client, tv } = await setUpWithInfo(t, { tizen: '6.0' });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt(APP_ID), label: 'one.wgt' });
    assert.deepStrictEqual((await client.result()).payload.code, undefined);
    delete tv.installed[APP_ID];
    client.send(Events.MyApps);
    assert.deepStrictEqual((await client.next(Events.MyApps)).missing.map(app => app.packageId), [APP_ID]);
    client.send(Events.AppLibrary, { action: 'forget-missing', packageIds: [APP_ID] });
    await client.next(Events.AppLibrary);
    client.send(Events.MyApps);
    assert.deepStrictEqual((await client.next(Events.MyApps)).missing, []);
    const file = path.join(home, '.tizenbrew-installer', 'library.json');
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).tvs[0].hostIp, '127.0.0.1');
});

test('a phone needs the PIN and may not do everything', async t => {
    const { client } = await setUpWithInfo(t, { tizen: '6.0' }, null, { TBI_PHONE_HOST: '127.0.0.1', TBI_PHONE_PORT: '18392' });
    client.send(Events.PhoneAccess, { active: true, texts: { title: '<b>Hi</b>', button: 'Go' } });
    const state = await until(() => client.events.map(event => event.type === Events.PhoneAccess && event.payload.active && event.payload).filter(Boolean)[0], 'phone access');
    const address = state.address.replace(/\/$/, '');
    const page = await fetch(address);
    const html = await page.text();
    assert.ok(!html.includes(state.pin) && !html.includes('<b>Hi') && html.includes('name="pin"'));
    assert.match(await (await fetch(`${address}/ui/dist/index.html/desktop`)).text(), /name="pin"/);
    const enter = pin => fetch(`${address}/pin`, { method: 'POST', body: new URLSearchParams({ pin }), redirect: 'manual' });
    const wrong = state.pin === '000000' ? '111111' : '000000';
    assert.strictEqual((await enter(wrong)).status, 403);
    const entered = await enter(state.pin);
    assert.strictEqual(entered.status, 303);
    const cookie = entered.headers.get('set-cookie').split(';')[0];
    assert.strictEqual((await fetch(`${address}/services/tizenbrew-installer-service/index.js`, { headers: { cookie } })).status, 404);
    for (const way of ['../', '%2e%2e/', '..%2f', '..%5c', '%252e%252e/']) {
        const status = await new Promise(resolve => http.get({ host: '127.0.0.1', port: 18392, path: `/ui/dist/${way}${way}services/tizenbrew-installer-service/index.js`, headers: { Host: '127.0.0.1:18392', cookie } }, response => { response.resume(); resolve(response.statusCode); }));
        assert.strictEqual(status, 404, way);
    }
    // Another name that leads to this computer.
    const foreign = await new Promise(resolve => http.get({ host: '127.0.0.1', port: 18392, path: '/', headers: { Host: 'evil.test:18392', cookie } }, response => { response.resume(); resolve(response.statusCode); }));
    assert.strictEqual(foreign, 403);

    const open = headers => new Promise(resolve => {
        const socket = new WebSocket(address.replace('http', 'ws'), { origin: address, headers });
        const events = [];
        socket.on('message', data => events.push(JSON.parse(data)));
        socket.on('open', () => resolve({ socket, events }));
        socket.on('error', () => resolve(null));
    });
    assert.strictEqual(await open({}), null);
    const phone = await open({ cookie });
    const ask = async (type, payload) => {
        phone.events.length = 0;
        phone.socket.send(JSON.stringify({ type, payload }));
        return until(() => phone.events.filter(event => event.type === Events.Error || event.type === type && type !== Events.PhoneAccess)[0], 'an answer for the phone');
    };
    assert.deepStrictEqual((await ask(Events.AppInfo)).payload.isPhone, true);
    assert.strictEqual((await ask(Events.AppLibrary, {})).payload.listFolder, null);
    for (const [type, payload] of [[Events.CertificateBackup, { action: 'export', password: 'long enough' }], [Events.Diagnostics], [Events.NavigateDirectory, '/'], [Events.DeleteConfiguration],
        [Events.PhoneAccess, { active: true }], [Events.AppInfo, { action: 'install' }], [Events.InstallPackage, { url: 'C:\\secret.wgt' }]]) {
        assert.strictEqual((await ask(type, payload)).type, Events.Error);
    }
    assert.ok(!JSON.stringify(phone.events).includes(state.pin));
    const closed = new Promise(resolve => phone.socket.once('close', resolve));
    for (let i = 0; i < 8; i++) await enter(wrong).catch(() => null);
    await closed;
    await assert.rejects(fetch(address));
});
