"use strict";

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const WebSocket = require('ws-new');
const { Events } = require('../utils/wsCommunication.js');
const {
    PACKAGE_ID, until, createWgt, createConfig, readConfig, writeConfig,
    listBackups, requestCertificate, readAuthorKey, Client, setUp
} = require('./serviceHarness.js');

test('mismatch, uninstall and automatic reinstall', async t => {
    const { client, tv, log } = await setUp(t, {});
    assert.deepStrictEqual(await client.connect(), { success: true });

    const wgt = await createWgt();
    client.send(Events.InstallFile, wgt);
    const failed = await client.result();
    assert.deepStrictEqual(failed.statuses, ['preparing', 'parsing', 'installing', 'failed']);
    assert.strictEqual(failed.payload.code, 'AUTHOR_CERT_MISMATCH');
    assert.deepStrictEqual(failed.payload.context, { packageId: PACKAGE_ID });
    assert.match(failed.payload.detail, /install failed\[118, -11\], reason: Author certificate not match/);
    assert.match(log(), /\[ERROR\] \[AUTHOR_CERT_MISMATCH\] install xvvl3S1bvH/);

    for (const packageId of ['otherApp01', 'x; reboot', null]) {
        client.send(Events.UninstallPackage, { packageId, reinstall: true });
        const rejected = await client.result();
        assert.strictEqual(rejected.payload.code, 'UNINSTALL_FAILED');
        assert.deepStrictEqual(rejected.statuses, []);
    }
    assert.ok(!tv.commands.some(command => command.includes('vd_appuninstall')));

    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    // The lock covers the uninstall and the reinstall.
    client.send(Events.InstallFile, wgt);
    const busy = await client.result();
    assert.strictEqual(busy.payload.code, 'INSTALL_IN_PROGRESS');
    const reinstalled = await client.result();
    assert.deepStrictEqual(busy.statuses.concat(reinstalled.statuses), ['preparing', 'parsing', 'uninstalling', 'installing', 'installed']);
    assert.strictEqual(reinstalled.payload.response, 0);
    assert.deepStrictEqual(tv.files['/home/owner/share/tmp/sdk_tools/package.wgt'], Buffer.from(wgt, 'base64'));
    assert.deepStrictEqual(tv.commands.filter(command => command.includes('vd_app')), [
        `shell:0 vd_appinstall ${PACKAGE_ID} /home/owner/share/tmp/sdk_tools/package.wgt`,
        `shell:0 vd_appuninstall ${PACKAGE_ID}`,
        `shell:0 vd_appinstall ${PACKAGE_ID} /home/owner/share/tmp/sdk_tools/package.wgt`
    ]);

    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    assert.strictEqual((await client.result()).payload.code, 'UNINSTALL_FAILED');
});

test('a failed uninstall is reported once and can be repeated', async t => {
    const { client, tv } = await setUp(t, { mode: 'uninstall-fails' });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'AUTHOR_CERT_MISMATCH');
    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    const failed = await client.result();
    assert.deepStrictEqual(failed.statuses, ['preparing', 'parsing', 'uninstalling', 'failed']);
    assert.strictEqual(failed.payload.code, 'UNINSTALL_FAILED');
    tv.settings.mode = 'normal';
    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    assert.strictEqual((await client.result()).payload.response, 0);
});

test('empty install output is not a success', async t => {
    const { client } = await setUp(t, { mode: 'empty' });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    const result = await client.result();
    assert.strictEqual(result.payload.code, 'INSTALL_NO_RESPONSE');
    assert.strictEqual(result.statuses.pop(), 'failed');
});

test('an install command that never answers times out', async t => {
    const { client } = await setUp(t, { mode: 'silent' }, { TBI_INSTALL_TIMEOUT_MS: '300' });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'INSTALL_NO_RESPONSE');
});

test('losing the TV during an install is reported', async t => {
    const { client, tv } = await setUp(t, { mode: 'silent' });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    await until(() => tv.commands.some(command => command.includes('vd_appinstall')), 'the install command');
    tv.dropConnections();
    assert.strictEqual((await client.result()).payload.code, 'TV_CONNECTION_LOST');
});

test('installs wait for a late Tizen version before deciding about re-signing', async t => {
    const { client, tv } = await setUp(t, { tizen: '7.0', sysinfoDelay: 500 });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    assert.deepStrictEqual((await client.result()).payload, { response: 2 });
    assert.ok(!tv.commands.some(command => command.includes('vd_appinstall')));
});

test('packages are signed again for Tizen 7, also when reinstalling', async t => {
    const { client, tv, home } = await setUp(t, { tizen: '7.0' });
    writeConfig(home, createConfig());
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    const failed = await client.result();
    assert.strictEqual(failed.payload.code, 'AUTHOR_CERT_MISMATCH');
    assert.deepStrictEqual(failed.statuses, ['preparing', 'resigning', 'parsing', 'installing', 'failed']);
    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    const reinstalled = await client.result();
    assert.strictEqual(reinstalled.payload.response, 0);
    assert.deepStrictEqual(reinstalled.statuses, ['preparing', 'resigning', 'parsing', 'uninstalling', 'installing', 'installed']);
    const zip = await JSZip.loadAsync(tv.files['/home/owner/share/tmp/sdk_tools/package.wgt']);
    assert.ok(zip.file('author-signature.xml') && zip.file('signature1.xml'));
});

test('connection problems have codes', async t => {
    const { client } = await setUp(t, null);
    const refused = await client.connect();
    assert.strictEqual(refused.success, false);
    assert.strictEqual(refused.error.code, 'TV_REFUSED');
    assert.strictEqual(refused.error.context.ip, '127.0.0.1');
    for (const ip of ['', '192.168.1', '300.1.1.1', 'a b', null]) assert.strictEqual((await client.connect(ip)).error.code, 'IP_INVALID', String(ip));

    client.send(Events.InstallFile, await createWgt());
    const failure = await client.next(Events.ConnectToTV);
    assert.strictEqual(failure.error.code, 'TV_NOT_CONNECTED');
});

test('a TV that closes the socket before the handshake is TV_RESET', async t => {
    const { client } = await setUp(t, { mode: 'reset' });
    assert.strictEqual((await client.connect()).error.code, 'TV_RESET');
});

test('running out of reconnect attempts is RECONNECT_FAILED', async t => {
    const { client, tv } = await setUp(t, {}, { TBI_MAX_RECONNECT_ATTEMPTS: '1' });
    await client.connect();
    await tv.close();
    const states = [];
    await until(() => {
        client.events.splice(0).forEach(event => event.type === Events.ConnectionStatus && states.push(event.payload));
        return states.some(state => state.status === 'ERROR');
    }, 'the final state');
    assert.strictEqual(states.find(state => state.status === 'DISCONNECTED').code, 'TV_CONNECTION_LOST');
    assert.strictEqual(states.pop().code, 'RECONNECT_FAILED');
});

test('bad input is answered and does not end the service', async t => {
    const { client, port, service } = await setUp(t, {});
    client.socket.send('{"token": nope');
    const invalid = await client.next(Events.Error);
    assert.strictEqual(invalid.code, 'UNKNOWN');
    assert.doesNotMatch(invalid.detail, /nope/);
    client.socket.send('null');
    assert.strictEqual((await client.next(Events.Error)).code, 'UNKNOWN');
    for (const folder of ['/does/not/exist', null]) {
        client.send(Events.NavigateDirectory, folder);
        assert.strictEqual((await client.next(Events.Error)).code, 'UNKNOWN');
    }

    await client.connect();
    for (const file of [null, Buffer.from('not a package').toString('base64'), await createWgt('x;reboot')]) {
        client.send(Events.InstallFile, file);
        assert.strictEqual((await client.result()).payload.code, 'PACKAGE_INVALID');
    }
    assert.strictEqual(service.exitCode, null);

    for (const origin of ['https://example.com', 'null', 'file://', 'chrome-extension://abc']) {
        const foreign = new WebSocket(`ws://127.0.0.1:${port}`, { origin });
        const status = await new Promise(resolve => {
            foreign.on('unexpected-response', (_, response) => resolve(response.statusCode));
            foreign.on('open', () => resolve('open'));
            foreign.on('error', () => { });
        });
        assert.strictEqual(status, 401, origin);
    }
});

test('certificates are backed up before they are deleted', async t => {
    const { client, home } = await setUp(t, null);
    const config = { authorCert: 'old-author', distributorCert: 'old-distributor', password: 'old-password' };
    writeConfig(home, config);

    client.send(Events.DeleteConfiguration);
    await client.next(Events.DeleteConfiguration);
    assert.strictEqual(readConfig(home).authorCert, null);
    assert.strictEqual(listBackups(home).length, 1);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(home, 'share', listBackups(home)[0]), 'utf8')), config);

    client.send(Events.DeleteConfiguration);
    await client.next(Events.DeleteConfiguration);
    assert.strictEqual(listBackups(home).length, 1);
});

test('a failed certificate request reaches the page and the UI without the token', async t => {
    const { client, authPort, log } = await setUp(t, null);
    const post = code => fetch(`http://127.0.0.1:${authPort}/`, { method: 'POST', body: new URLSearchParams({ code }) });
    const response = await post('{"access_token":"s3cr3t",');
    assert.strictEqual(response.status, 400);
    assert.strictEqual((await response.json()).code, 'CERTIFICATE_CREATE_FAILED');
    assert.strictEqual((await client.next(Events.Error)).code, 'CERTIFICATE_CREATE_FAILED');

    assert.strictEqual((await requestCertificate(authPort)).status, 503);
    assert.strictEqual((await client.next(Events.ConnectToTV)).error.code, 'TV_NOT_CONNECTED');
    assert.doesNotMatch(log(), /s3cr3t/);
});

async function failWithMismatch(client) {
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'AUTHOR_CERT_MISMATCH');
}

const REINSTALL = { packageId: PACKAGE_ID, reinstall: true };
const countUninstalls = tv => tv.commands.filter(command => command.includes('vd_appuninstall')).length;

test('a failed transfer leaves the old app installed', async t => {
    const { client, tv } = await setUp(t, {});
    await failWithMismatch(client);
    tv.settings.mode = 'transfer-fails';
    client.send(Events.UninstallPackage, REINSTALL);
    const failed = await client.result();
    assert.strictEqual(failed.payload.code, 'FILE_TRANSFER_FAILED');
    assert.strictEqual(failed.payload.context.removed, undefined);
    assert.strictEqual(tv.installed[PACKAGE_ID], 'old');
    assert.strictEqual(countUninstalls(tv), 0);
});

test('a TV restart after the uninstall can be recovered with the same request', async t => {
    const { client, tv } = await setUp(t, {});
    await failWithMismatch(client);
    tv.settings.mode = 'drop-after-uninstall';
    client.send(Events.UninstallPackage, REINSTALL);
    const failed = await client.result();
    assert.strictEqual(failed.payload.code, 'TV_CONNECTION_LOST');
    assert.strictEqual(failed.payload.context.removed, true);
    assert.strictEqual(tv.installed[PACKAGE_ID], undefined);

    await until(() => client.events.some(event => event.type === Events.ConnectionStatus && event.payload.status === 'CONNECTED'), 'the reconnect');
    client.send(Events.UninstallPackage, REINSTALL);
    const retried = await client.result();
    assert.strictEqual(retried.payload.response, 0);
    assert.deepStrictEqual(retried.statuses, ['preparing', 'parsing', 'installing', 'installed']);
    assert.strictEqual(tv.installed[PACKAGE_ID], 'current');
    assert.strictEqual(countUninstalls(tv), 1);
});

test('an uninstall with an unknown outcome can be repeated although the app is gone', async t => {
    const { client, tv } = await setUp(t, {});
    await failWithMismatch(client);
    tv.settings.mode = 'drop-during-uninstall';
    client.send(Events.UninstallPackage, REINSTALL);
    const failed = await client.result();
    assert.strictEqual(failed.payload.code, 'TV_CONNECTION_LOST');
    assert.strictEqual(failed.payload.context.removed, undefined);
    await until(() => client.events.some(event => event.type === Events.ConnectionStatus && event.payload.status === 'CONNECTED'), 'the reconnect');
    client.send(Events.UninstallPackage, REINSTALL);
    assert.strictEqual((await client.result()).payload.response, 0);
    assert.strictEqual(tv.installed[PACKAGE_ID], 'current');
});

test('an unknown Tizen version never installs unsigned and never uninstalls', async t => {
    const { client, tv, home } = await setUp(t, { mode: 'silent-sysinfo' });
    await client.connect();
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'TV_VERSION_UNKNOWN');
    assert.ok(!tv.commands.some(command => command.includes('vd_app')));

    writeConfig(home, createConfig());
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'AUTHOR_CERT_MISMATCH');
    const zip = await JSZip.loadAsync(tv.files['/home/owner/share/tmp/sdk_tools/package.wgt']);
    assert.ok(zip.file('author-signature.xml'));

    client.send(Events.UninstallPackage, REINSTALL);
    assert.strictEqual((await client.result()).payload.code, 'TV_VERSION_UNKNOWN');
    assert.strictEqual(tv.installed[PACKAGE_ID], 'old');
    assert.strictEqual(countUninstalls(tv), 0);
});

test('a page opened during a job gets its state and result', async t => {
    const { client, tv, port } = await setUp(t, { delay: 60 });
    assert.deepStrictEqual(await client.next(Events.JobState), { id: 0, running: false, kind: null, status: null });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt(), label: 'My app.wgt' });
    const accepted = await client.next(Events.JobState);
    assert.deepStrictEqual(accepted, { id: accepted.id, running: true, kind: 'install', label: 'My app.wgt', status: 'installStatus.preparing' });
    await client.result();
    const failed = await client.next(Events.JobState);
    assert.strictEqual(failed.id, accepted.id);
    assert.strictEqual(failed.running, false);
    assert.strictEqual(failed.result.error.code, 'AUTHOR_CERT_MISMATCH');

    client.send(Events.UninstallPackage, REINSTALL);
    await until(() => tv.commands.some(command => command.includes('vd_appuninstall')), 'the uninstall');
    client.socket.terminate();
    const reloaded = new Client(port);
    t.after(() => reloaded.socket.terminate());
    const running = await reloaded.next(Events.JobState);
    assert.ok(running.id > failed.id);
    assert.deepStrictEqual(running, { id: running.id, running: true, kind: 'reinstall', label: 'My app.wgt', packageId: PACKAGE_ID, name: 'Test', version: '1.0.0', status: 'installStatus.uninstalling' });

    // A refusal only concerns the page that asked.
    const other = new Client(port);
    t.after(() => other.socket.terminate());
    await other.next(Events.JobState);
    other.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await other.next(Events.Error)).code, 'INSTALL_IN_PROGRESS');

    assert.strictEqual((await reloaded.result()).payload.response, 0);
    const done = await reloaded.next(Events.JobState);
    assert.deepStrictEqual([done.id, done.running, done.status, done.result], [running.id, false, 'installStatus.installed', { ok: true }]);

    const late = new Client(port);
    t.after(() => late.socket.terminate());
    assert.deepStrictEqual(await late.next(Events.JobState), done);
});

test('the service is reachable through both loopback addresses only', async t => {
    const { port, authPort } = await setUp(t, null);
    const hosts = ['127.0.0.1', 'localhost'];
    const interfaces = os.networkInterfaces();
    const addresses = Object.keys(interfaces).reduce((all, name) => all.concat(interfaces[name]), []);
    if (addresses.some(address => address.address === '::1')) hosts.push('[::1]');
    for (const host of hosts) {
        assert.strictEqual((await fetch(`http://${host}:${port}/__tizenbrew_reimagined/health`)).status, 200, host);
        assert.strictEqual((await fetch(`http://${host}:${authPort}/`)).status, 200, host);
        const socket = new WebSocket(`ws://${host}:${port}`, { origin: `http://${host}:${port}` });
        await new Promise((resolve, reject) => {
            socket.on('open', resolve);
            socket.on('error', reject);
        });
        socket.terminate();
    }
    const lan = addresses.find(address => !address.internal && /^\d+\./.test(address.address));
    if (!lan) return;
    for (const lanPort of [port, authPort]) {
        const reachable = await new Promise(resolve => {
            const socket = net.connect(lanPort, lan.address);
            socket.setTimeout(1000, () => resolve(false));
            socket.on('connect', () => resolve(true));
            socket.on('error', () => resolve(false));
            t.after(() => socket.destroy());
        });
        assert.strictEqual(reachable, false);
    }
});

test('signing in again keeps the author certificate until the TV refuses it', async t => {
    const { client, tv, home, authPort, log } = await setUp(t, { tizen: '7.0', installed: { [PACKAGE_ID]: 'current' } });
    const countAuthors = () => log().split('STUB author').length - 1;
    await client.connect();

    // First certificate.
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.deepStrictEqual(await client.next(Events.InstallPackage), { response: 1, authorReused: false });
    const first = readConfig(home);
    assert.strictEqual(countAuthors(), 1);
    assert.strictEqual(tv.files['/home/owner/share/tmp/sdk_tools/device-profile.xml'].toString(), '<profile/>');

    // The next one keeps the author, and the result signs packages the TV accepts.
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.deepStrictEqual(await client.next(Events.InstallPackage), { response: 1, authorReused: true });
    const second = readConfig(home);
    assert.deepStrictEqual([second.authorCert, second.password], [first.authorCert, first.password]);
    assert.notStrictEqual(second.distributorCert, first.distributorCert);
    assert.strictEqual(countAuthors(), 1);
    assert.strictEqual(listBackups(home).length, 1);

    // Refused after a reuse: the next certificate has a new author.
    tv.settings.mode = 'certificate-invalid';
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'CERTIFICATE_INVALID');
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.deepStrictEqual(await client.next(Events.InstallPackage), { response: 1, authorReused: false });
    const third = readConfig(home);
    assert.notStrictEqual(readAuthorKey(third), readAuthorKey(first));
    assert.strictEqual(countAuthors(), 2);
    assert.strictEqual(listBackups(home).length, 2);

    // Accepted after a reuse: a later refusal has another cause and does not cost the author certificate.
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.strictEqual((await client.next(Events.InstallPackage)).authorReused, true);
    tv.settings.mode = 'normal';
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.response, 0);
    tv.settings.mode = 'certificate-invalid';
    client.send(Events.InstallFile, await createWgt());
    assert.strictEqual((await client.result()).payload.code, 'CERTIFICATE_INVALID');
    assert.strictEqual((await requestCertificate(authPort)).status, 200);
    assert.strictEqual((await client.next(Events.InstallPackage)).authorReused, true);
    assert.strictEqual(readConfig(home).authorCert, third.authorCert);
    assert.doesNotMatch(log(), /s3cr3t/);
});

test('a certificate request without an answer ends and a late one changes nothing', async t => {
    const { client, home, authPort } = await setUp(t, {}, { STUB_DELAY: '1200', TBI_CERTIFICATE_TIMEOUT_MS: '800' });
    const config = createConfig();
    writeConfig(home, config);
    await client.connect();
    const first = requestCertificate(authPort);
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.strictEqual((await requestCertificate(authPort)).status, 409);
    assert.match((await client.next(Events.Error)).detail, /already being created/);
    assert.strictEqual((await first).status, 500);
    const timedOut = await client.next(Events.Error);
    assert.strictEqual(timedOut.code, 'CERTIFICATE_CREATE_FAILED');
    assert.match(timedOut.detail, /did not answer/);

    // Long enough for both late answers of the first request.
    await new Promise(resolve => setTimeout(resolve, 2500));
    assert.deepStrictEqual(readConfig(home), config);
    assert.deepStrictEqual(listBackups(home), []);
    assert.notStrictEqual((await requestCertificate(authPort)).status, 409);
});

test('tells its version, its build and whether it is busy', async t => {
    const build = 'a'.repeat(64);
    const { client, port, tv } = await setUp(t, { tizen: '6.5', delay: 300 }, { TBI_BUILD: build });
    const read = () => fetch(`http://127.0.0.1:${port}/__tizenbrew_reimagined/info`).then(response => response.text());
    const { version } = require('../package.json');
    assert.strictEqual(await read(), `${version}\n${build}\nidle\n1`);
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt(), label: 'Test.wgt' });
    await client.next(Events.JobState);
    assert.strictEqual(await read(), `${version}\n${build}\nbusy\n1`);
    await client.result();
    await until(async () => (await read()).includes('\nidle\n'), 'the end of the job');
    assert.ok(tv);
});
