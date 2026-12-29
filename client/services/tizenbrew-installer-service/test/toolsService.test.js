"use strict";

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { PACKAGE_ID, until, createWgt, createConfig, readConfig, writeConfig, listBackups, readAuthorKey, requestCertificate, setUp } = require('./serviceHarness.js');
const { createFakeTvInfo } = require('./fakeTvInfo.js');
const { Events } = require('../utils/wsCommunication.js');
const { version } = require('../package.json');

async function setUpWithInfo(t, tvOptions, info, env) {
    const page = createFakeTvInfo(Object.assign({ developerMode: '1', developerIP: '192.168.1.20' }, info));
    const apiPort = await page.listen();
    t.after(() => page.close());
    return Object.assign({ page }, await setUp(t, tvOptions, Object.assign({ TBI_TV_API_PORT: apiPort }, env)));
}

test('certificates move to another computer', async t => {
    const first = await setUp(t, null);
    first.client.send(Events.CertificateBackup, { action: 'export', password: 'long enough' });
    assert.strictEqual((await first.client.next(Events.CertificateBackup)).error, 'NO_CERTIFICATE');
    const config = createConfig();
    writeConfig(first.home, config);
    first.client.send(Events.CertificateBackup, { action: 'status' });
    const status = await first.client.next(Events.CertificateBackup);
    assert.strictEqual(status.certificate.isPresent, true);
    assert.strictEqual(status.certificate.backedUpAt, null);
    assert.deepStrictEqual(Object.keys(status), ['action', 'ok', 'certificate']);
    first.client.send(Events.CertificateBackup, { action: 'export', password: 'long enough' });
    const { file, certificate } = await first.client.next(Events.CertificateBackup);
    assert.match(file.name, /^TizenBrew-certificate-[\d-]+\.tbcert$/);
    assert.ok(certificate.backedUpAt);
    assert.ok(!first.log().includes('long enough'));

    const second = await setUp(t, { tizen: '7.0' });
    writeConfig(second.home, createConfig());
    second.client.send(Events.CertificateBackup, { action: 'import', content: file.content, password: 'wrong password' });
    assert.strictEqual((await second.client.next(Events.CertificateBackup)).error, 'PASSWORD_WRONG');
    assert.notStrictEqual(readConfig(second.home).authorCert, config.authorCert);
    second.client.send(Events.CertificateBackup, { action: 'import', content: file.content, password: 'long enough' });
    assert.strictEqual((await second.client.next(Events.CertificateBackup)).ok, true);
    assert.strictEqual(readAuthorKey(readConfig(second.home)), readAuthorKey(config));
    assert.strictEqual(listBackups(second.home).length, 1);

    // A later sign-in changes the certificates, so the backup is no longer complete.
    await second.client.connect();
    assert.strictEqual((await requestCertificate(second.authPort)).status, 200);
    second.client.send(Events.CertificateBackup, { action: 'status' });
    assert.strictEqual((await second.client.next(Events.CertificateBackup)).certificate.backedUpAt, null);
    assert.strictEqual(readAuthorKey(readConfig(second.home)), readAuthorKey(config));
});

test('lists the apps of the TV and removes only those', async t => {
    const { client, tv } = await setUpWithInfo(t, { installed: { SideLoad01: 'current' }, titles: { SideLoad01: 'My app' } });
    client.send(Events.MyApps);
    assert.strictEqual((await client.next(Events.MyApps)).error.code, 'TV_NOT_CONNECTED');
    await client.connect();
    client.send(Events.RemoveApp, { packageId: 'SideLoad01' });
    assert.strictEqual((await client.result()).payload.code, 'UNINSTALL_FAILED');

    client.send(Events.InstallFile, { data: await createWgt('FromFile01'), label: 'mine.wgt' });
    assert.strictEqual((await client.result()).payload.response, 0);
    client.send(Events.MyApps);
    const list = await client.next(Events.MyApps);
    assert.strictEqual(list.isFromTv, true);
    assert.deepStrictEqual(list.apps.map(app => [app.packageId, app.name, app.version]).sort(), [
        ['FromFile01', 'Test', '1.0.0'], ['SideLoad01', 'My app', '1.0.0'], [PACKAGE_ID, 'TizenBrew', '1.0.0']
    ].sort());

    for (const packageId of ['9Ur5IzDKqV', 'x; reboot', undefined]) {
        client.send(Events.RemoveApp, { packageId });
        assert.strictEqual((await client.result()).payload.code, 'UNINSTALL_FAILED');
    }
    assert.ok(!tv.commands.some(command => command.includes('vd_appuninstall')));
    client.send(Events.RemoveApp, { packageId: 'SideLoad01', label: 'My app' });
    const removed = await client.result();
    assert.deepStrictEqual(removed.statuses, ['preparing', 'uninstalling', 'removed']);
    assert.strictEqual((await client.next(Events.JobState)).kind, 'remove');
    assert.ok(!tv.installed.SideLoad01);
});

test('a TV without a list still shows what this computer installed', async t => {
    const { client } = await setUpWithInfo(t, { mode: 'no-list' });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt('FromFile01') });
    await client.result();
    client.send(Events.MyApps);
    const list = await client.next(Events.MyApps);
    assert.strictEqual(list.isFromTv, false);
    assert.deepStrictEqual(list.apps.map(app => app.packageId), ['FromFile01']);
});

test('remembers and renames TVs', async t => {
    const { client } = await setUpWithInfo(t, {}, { id: 'uuid:living', name: '[TV] Samsung', modelName: 'QE55' });
    assert.deepStrictEqual((await client.next(Events.SavedTVs)).tvs, []);
    await client.connect();
    const saved = await until(async () => {
        const { tvs } = await client.next(Events.SavedTVs);
        return tvs.length && tvs[0];
    }, 'the saved TV');
    assert.deepStrictEqual([saved.id, saved.ip, saved.model], ['uuid:living', '127.0.0.1', 'QE55']);
    client.send(Events.SavedTVs, { action: 'rename', id: 'uuid:living', label: 'Living room' });
    assert.strictEqual((await client.next(Events.SavedTVs)).tvs[0].label, 'Living room');
    client.send(Events.SavedTVs, { action: 'forget', id: 'uuid:living' });
    assert.deepStrictEqual((await client.next(Events.SavedTVs)).tvs, []);
});

test('the final check follows the TV to the end without reporting a lost connection', async t => {
    const { client, page, tv } = await setUpWithInfo(t, { installed: { xvvl3S1bvH: 'current' } });
    const waitFor = state => until(async () => (await client.next(Events.FinalCheck)).state === state, state);
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt(PACKAGE_ID) });
    assert.strictEqual((await client.result()).payload.response, 0);
    client.send(Events.FinalCheck, { active: true });
    await waitFor('host-pc');
    page.device.developerIP = '127.0.0.1';
    await waitFor('restart');
    tv.settings.mode = 'reset';
    tv.dropConnections();
    await waitFor('done');
    const last = await until(() => client.events.filter(event => event.type === Events.ConnectionStatus).pop(), 'the connection state', 0).catch(() => null);
    assert.ok(!last || last.payload.status !== 'RECONNECTING');
    client.send(Events.FinalCheck, { active: false });
    assert.strictEqual((await client.next(Events.FinalCheck)).active, false);
});

test('the final check starts by itself after TizenBrew only', async t => {
    const { client } = await setUpWithInfo(t, { installed: { xvvl3S1bvH: 'current' } });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt('OtherApp01') });
    await client.result();
    assert.ok(!client.events.some(event => event.type === Events.FinalCheck && event.payload.active));
    client.send(Events.InstallFile, { data: await createWgt(PACKAGE_ID) });
    assert.strictEqual((await client.next(Events.FinalCheck)).active, true);
});

test('diagnostics tell the version and hide the home folder', async t => {
    const { client, home } = await setUpWithInfo(t, {}, { id: 'uuid:secret-id', name: 'TV of Mario' });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt() });
    await client.result();
    client.send(Events.Diagnostics);
    const { text } = await client.next(Events.Diagnostics);
    assert.ok(text.includes(`Version: ${version}`));
    assert.match(text, /Error: \[AUTHOR_CERT_MISMATCH\]/);
    assert.ok(!text.includes(home) && !text.includes('Mario') && !text.includes('secret-id'));
});

test('a public report describes the TV without names or addresses', async t => {
    const { client, home } = await setUpWithInfo(t, {}, {
        id: 'uuid:secret-id', name: 'TV of Mario', ssid: 'Casa Rossi', wifiMac: 'a0:b1:c2:d3:e4:f5', modelName: 'QE55Q60CAUXZT', model: '23_NKL_UHD_T09', resolution: '3840x2160'
    });
    await client.connect();
    client.send(Events.InstallFile, { data: await createWgt() });
    await client.result();
    client.send(Events.Diagnostics, { action: 'report' });
    const { report } = await client.next(Events.Diagnostics);
    assert.match(report.tv, /^Samsung QE55Q60CAUXZT from 2023/);
    assert.ok(report.system.endsWith(`version ${version}`));
    const text = report.details.concat(report.log).join('\n');
    assert.match(text, /TV: QE55Q60CAUXZT \(23_NKL_UHD_T09\)/);
    assert.match(text, /Resolution: 3840x2160/);
    assert.match(text, /Connection: CONNECTED/);
    assert.match(text, /Error: \[AUTHOR_CERT_MISMATCH\]/);
    assert.ok(report.log.length > 0);
    [home, 'Mario', 'secret-id', 'Rossi', 'a0:b1', '192.168.'].forEach(secret => assert.ok(!text.includes(secret), secret));
});

test('installs several files of this computer one after another', async t => {
    const { client, tv } = await setUp(t, {});
    await client.connect();
    const add = async (id, packageId) => client.send(Events.InstallQueue, { action: 'upload', id, label: `${packageId}.wgt`, data: await createWgt(packageId) });
    await add('upload:1', 'FromFile01');
    await add('upload:2', PACKAGE_ID);
    await add('upload:3', 'FromFile03');
    client.send(Events.InstallQueue, { action: 'add', files: ['upload:1', 'upload:2', 'upload:gone', 'upload:3'].map(file => ({ file, label: file })) });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await client.result()).payload.code || 'ok');
    assert.deepStrictEqual(codes, ['ok', 'AUTHOR_CERT_MISMATCH', 'PACKAGE_INVALID', 'ok']);
    const job = await client.next(Events.JobState);
    assert.deepStrictEqual([job.uploadId, job.label, job.marketFile], ['upload:3', 'FromFile03.wgt', undefined]);
    assert.deepStrictEqual((await client.next(Events.InstallQueue)).items.map(item => item.state), ['done', 'failed', 'failed', 'done']);
    assert.deepStrictEqual([tv.installed.FromFile01, tv.installed.FromFile03], ['current', 'current']);

    // The refused file is still there, so it can be repeated without choosing it again.
    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    assert.strictEqual((await client.result()).payload.response, 0);
    assert.deepStrictEqual((await client.next(Events.InstallQueue)).items.map(item => item.state), ['done', 'done', 'failed', 'done']);
});

test('finds the streaming program of this computer', async t => {
    const server = http.createServer((_, res) => res.end(server.answer));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => { server.close(); server.closeAllConnections(); });
    const { client } = await setUp(t, null, { TBI_GAME_HOST_PORT: server.address().port });
    const ask = async answer => {
        server.answer = answer;
        client.send(Events.GameHost, {});
        return client.next(Events.GameHost);
    };
    const running = await ask('<?xml version="1.0"?><root status_code="200"><hostname>Tom &amp; Co</hostname><GfeVersion>3.23.0.74</GfeVersion></root>');
    assert.deepStrictEqual([running.isRunning, running.name], [true, 'Tom & Co']);
    assert.ok(running.address === null || /^\d+(\.\d+){3}$/.test(running.address), String(running.address));
    assert.deepStrictEqual(await ask('<html><hostname>router</hostname></html>'), { isRunning: false, name: null, address: running.address });
    server.close();
    server.closeAllConnections();
    client.send(Events.GameHost, {});
    assert.strictEqual((await client.next(Events.GameHost)).isRunning, false);
});
