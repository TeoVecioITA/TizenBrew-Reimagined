"use strict";

const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('crypto');
const { EventEmitter } = require('events');
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const forge = require('node-forge');
const { until, setUp } = require('./serviceHarness.js');
const request = require('../utils/HttpClient.js');
const { createSelfUpdate, findAsset, assetName } = require('../utils/SelfUpdate.js');
const { createUpdateCheck } = require('../utils/UpdateCheck.js');
const { Events } = require('../utils/wsCommunication.js');
const { version } = require('../package.json');

const sha256 = content => createHash('sha256').update(content).digest('hex');

function listen(t, server) {
    t.after(() => { server.close(); if (server.closeAllConnections) server.closeAllConnections(); });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function folder(t) {
    const name = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-update-'));
    t.after(() => fs.rmSync(name, { recursive: true, force: true, maxRetries: 5 }));
    return name;
}

test('every computer gets its own file, and only with a hash from the own repository', () => {
    assert.deepStrictEqual([['win32', 'x64'], ['darwin', 'arm64'], ['linux', 'x64'], ['tizen', 'arm']].map(args => assetName(...args)), [
        'TizenBrew-Reimagined_Windows_x64.exe', 'TizenBrew-Reimagined_MacOS_arm64.zip', 'TizenBrew-Reimagined_Linux_x64.tar.gz', null
    ]);
    const downloads = 'https://github.com/me/app/releases/download/';
    const asset = { name: 'a.exe', size: 5, digest: `sha256:${'a'.repeat(64)}`, browser_download_url: `${downloads}v2/a.exe` };
    const find = changes => findAsset({ assets: [null, Object.assign({}, asset, changes)] }, 'a.exe', downloads);
    assert.deepStrictEqual(find({}), { name: 'a.exe', url: asset.browser_download_url, size: 5, sha256: 'a'.repeat(64) });
    [{ digest: null }, { digest: 'sha256:x' }, { size: 0 }, { size: 1e12 }, { name: 'b.exe' }, { browser_download_url: 'https://github.com/other/app/releases/download/v2/a.exe' }]
        .forEach(changes => assert.strictEqual(find(changes), null, JSON.stringify(changes)));
    assert.strictEqual(findAsset({}, 'a.exe', downloads), null);
});

test('looks again soon while the computer is offline', async () => {
    let time = 1e12;
    let isOnline = false;
    const lines = [];
    const check = createUpdateCheck({ repo: 'me/app', version: '2.0.0', now: () => time, log: (...line) => lines.push(line), request: async () => {
        if (!isOnline) throw new Error('offline');
        return { ok: true, status: 200, json: async () => ({ tag_name: 'v2.1.0' }) };
    } });
    for (let i = 0; i < 3; i++) {
        assert.strictEqual((await check.check()).failed, true);
        time += 30000;
    }
    assert.strictEqual(lines.length, 1);
    isOnline = true;
    assert.strictEqual((await check.check()).update.version, '2.1.0');
    assert.deepStrictEqual(check.getUpdate(), { version: '2.1.0', asset: null });
});

test('the update is only downloaded from a server with a valid certificate', async t => {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const certificate = forge.pki.createCertificate();
    certificate.publicKey = keys.publicKey;
    certificate.serialNumber = '01';
    certificate.validity.notAfter = new Date(Date.now() + 1e9);
    certificate.setSubject([{ name: 'commonName', value: '127.0.0.1' }]);
    certificate.setIssuer([{ name: 'commonName', value: '127.0.0.1' }]);
    certificate.sign(keys.privateKey, forge.md.sha256.create());
    const secure = https.createServer({ key: forge.pki.privateKeyToPem(keys.privateKey), cert: forge.pki.certificateToPem(certificate) }, (_, res) => res.end('x'));
    const port = await listen(t, secure);
    const before = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    t.after(() => { if (before === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = before; });
    assert.strictEqual((await request(`https://127.0.0.1:${port}/`, 5000)).ok, true);
    await assert.rejects(request.secure(`https://127.0.0.1:${port}/`, 5000), /certificate|self.signed/i);
});

function createUpdate(t, content, changes) {
    const directory = path.join(folder(t), 'update');
    const program = path.join(path.dirname(directory), 'app.exe');
    fs.writeFileSync(program, 'old');
    const states = [];
    const started = [];
    const settings = Object.assign({
        platform: 'win32', program, directory, env: {}, log: () => { }, isBusy: () => false, release: async () => { }, restartTimeout: 50,
        request: async (_, __, ___, onProgress) => { onProgress(content.length / 2); return { ok: true, buffer: async () => Buffer.from(content) }; },
        getUpdate: () => ({ version: '9.0.0', asset: { name: 'a.exe', url: 'x', size: 7, sha256: sha256('content') } }),
        onUpdate: () => states.push(update.getState()),
        spawn: (command, args, options) => {
            started.push({ content: fs.readFileSync(command, 'utf8'), args, options });
            const child = Object.assign(new EventEmitter(), { unref: () => { } });
            setImmediate(() => child.emit('spawn'));
            return child;
        }
    }, changes);
    const update = createSelfUpdate(settings);
    return { update, states, started, program, directory, settings };
}

test('starts the checked download with the file it has to replace', async t => {
    let isBusy = true;
    const { update, states, started, program, directory } = createUpdate(t, 'content', { isBusy: () => isBusy });
    fs.mkdirSync(directory);
    fs.writeFileSync(path.join(directory, 'earlier.exe'), 'x');
    assert.strictEqual(update.start(), true);
    assert.strictEqual(update.start(), false);
    await until(() => update.getState().phase === 'waiting', 'the end of the install on the TV');
    assert.strictEqual(started.length, 0);
    isBusy = false;
    await until(() => started.length, 'the start');
    assert.deepStrictEqual([started[0].content, started[0].args, started[0].options.detached], ['content', ['--update', program], true]);
    assert.deepStrictEqual(fs.readdirSync(directory), ['9.0.0-a.exe']);
    // The new version never closed this one, so the user can try again.
    await until(() => update.getState().phase === 'failed', 'the timeout');
    assert.deepStrictEqual(states.map(state => state.phase), ['downloading', 'downloading', 'waiting', 'restarting', 'failed']);
    assert.strictEqual(states[1].progress, 50);
    assert.strictEqual(update.start(), true);
    await until(() => started.length === 2, 'the second start');
    await until(() => update.getState().phase === 'failed', 'the second timeout');
});

test('never starts a download that GitHub does not describe', async t => {
    for (const changes of [{}, { request: async () => ({ ok: false, status: 404 }) }, { request: async () => { throw new Error('offline'); } }]) {
        const { update, started, program } = createUpdate(t, 'c0ntent', changes);
        update.start();
        await until(() => update.getState().phase === 'failed', 'the failure');
        assert.strictEqual(started.length, 0);
        assert.strictEqual(fs.readFileSync(program, 'utf8'), 'old');
    }
    const { update, settings } = createUpdate(t, 'content', { program: null });
    assert.strictEqual(update.canInstall(), false);
    assert.strictEqual(update.start(), false);
    settings.program = path.join(settings.directory, 'missing.exe');
    assert.strictEqual(createSelfUpdate(settings).canInstall(), false);
});

test('the page hears of a new version by itself, once the computer is online', async t => {
    const server = http.createServer((req, res) => {
        if (!server.isOnline) return req.socket.destroy();
        res.end(JSON.stringify({ tag_name: 'v99.0.0', assets: [] }));
    });
    const port = await listen(t, server);
    const { client } = await setUp(t, null, { TBI_UPDATE_CHECK: '1', TBI_UPDATE_API: `http://127.0.0.1:${port}` });
    client.send(Events.AppInfo, {});
    let info;
    do info = await client.next(Events.AppInfo); while (!info.failed);
    assert.deepStrictEqual([info.version, info.update, info.canInstall, info.install.phase], [version, null, false, 'idle']);
    server.isOnline = true;
    client.send(Events.AppInfo, { force: true });
    do info = await client.next(Events.AppInfo); while (!info.update);
    assert.strictEqual(info.update.version, '99.0.0');
    // Started from the source code there is no program to replace.
    client.send(Events.AppInfo, { action: 'install' });
    info = await client.next(Events.AppInfo);
    assert.deepStrictEqual([info.canInstall, info.install.phase], [false, 'idle']);
});
