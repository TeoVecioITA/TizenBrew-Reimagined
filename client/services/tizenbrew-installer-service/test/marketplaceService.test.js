"use strict";

const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws-new');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { PACKAGE_ID, until, createWgt, createConfig, writeConfig, setUp } = require('./serviceHarness.js');
const { Events } = require('../utils/wsCommunication.js');
const request = require('../utils/HttpClient.js');

const REQUIRE = `--require ${JSON.stringify(path.join(__dirname, 'stubMarket.js').replace(/\\/g, '/'))}`;

let marketFolder;

async function setUpMarket(t, tvOptions, apps) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-market-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    marketFolder = folder;
    const assets = [];
    const entries = [];
    for (const app of apps) {
        const content = Buffer.from(await createWgt(app.packageId || 'MarketApp1'), 'base64');
        fs.writeFileSync(path.join(folder, app.file), app.served || content);
        assets.push({
            name: app.file, size: content.length, digest: `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`,
            browser_download_url: `https://github.com/Apps2Samsung/tizen-community-packages/releases/download/community-1/${app.file}`,
            required_version: app.requires || '3.0', package_version: app.version || '1.0.0', package_id: app.packageId || 'MarketApp1'
        });
        entries.push({ file: app.file, name: app.name, description: 'Test', category: 'other', group: null, variant: 'x', repo: 'owner/app', host: 'github' });
    }
    const payload = Buffer.from(JSON.stringify({
        schemaVersion: 1, generatedAt: new Date().toISOString(),
        providers: [{ id: 'tizen-community', releases: [{ assets }], catalog: { schemaVersion: 1, categories: { other: 'Other' }, apps: entries, removed: [] } }]
    }));
    const key = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    fs.writeFileSync(path.join(folder, 'key.pem'), key.publicKey.export({ type: 'spki', format: 'pem' }));
    const signature = crypto.createSign('RSA-SHA256').update(payload).sign(key.privateKey, 'base64');
    fs.writeFileSync(path.join(folder, 'resolved.json.signed'), Buffer.concat([Buffer.from(`${signature}\n`), payload]));
    return setUp(t, tvOptions, { STUB_MARKET: folder, NODE_OPTIONS: REQUIRE });
}

const installs = tv => tv.commands.filter(command => command.includes('vd_appinstall'));

test('the catalog is available before and after connecting to a TV', async t => {
    const { client } = await setUpMarket(t, { tizen: '6.5' }, [{ file: 'App.wgt', name: 'App' }]);
    client.send(Events.MarketCatalog);
    const before = await client.next(Events.MarketCatalog);
    assert.strictEqual(before.tvVersion, null);
    assert.deepStrictEqual(before.apps.map(app => app.name), ['App']);
    await client.connect();
    client.send(Events.MarketCatalog, {});
    assert.strictEqual((await client.next(Events.MarketCatalog)).tvVersion, '6.5');
});

test('without a connection the apps are compared with the last TV', async t => {
    const { client, home, tv } = await setUpMarket(t, { tizen: '6.5' }, [{ file: 'App.wgt', name: 'App' }]);
    await client.connect();
    client.send(Events.MarketCatalog, {});
    await client.next(Events.MarketCatalog);
    const file = path.join(home, '.tizenbrew-installer', 'library.json');
    await until(() => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('"6.5"'), 'the saved version');
    await tv.close();
    await until(() => client.events.some(event => event.type === Events.ConnectionStatus && !event.payload.connected), 'the lost connection');
    client.send(Events.MarketCatalog, {});
    assert.strictEqual((await client.next(Events.MarketCatalog)).tvVersion, '6.5');
});

test('installs a marketplace app by its file name', async t => {
    const { client, tv } = await setUpMarket(t, {}, [{ file: 'App.wgt', name: 'My App' }]);
    await client.connect();
    client.send(Events.InstallPackage, { marketFile: 'App.wgt', url: 'someone/else' });
    const result = await client.result();
    assert.deepStrictEqual(result.statuses, ['preparing', 'fetching', 'parsing', 'installing', 'installed']);
    assert.strictEqual(result.payload.response, 0);
    const job = await client.next(Events.JobState);
    assert.strictEqual(job.label, 'My App');
    assert.strictEqual(job.marketFile, 'App.wgt');
    assert.deepStrictEqual(job.result, { ok: true });
    assert.strictEqual(installs(tv).length, 1);
});

test('an update goes over the installed app and never uninstalls it', async t => {
    const { client, tv } = await setUpMarket(t, {}, [{ file: 'App.wgt', name: 'My App' }, { file: 'Brew.wgt', name: 'Brew', packageId: PACKAGE_ID }]);
    await client.connect();
    for (let count = 1; count <= 2; count++) {
        client.send(Events.InstallPackage, { marketFile: 'App.wgt' });
        assert.strictEqual((await client.result()).payload.response, 0);
        assert.strictEqual(installs(tv).length, count);
    }
    // Also not when the TV refuses the certificate: the user has to ask for it.
    client.send(Events.InstallPackage, { marketFile: 'Brew.wgt' });
    assert.strictEqual((await client.result()).payload.code, 'AUTHOR_CERT_MISMATCH');
    assert.ok(!tv.commands.some(command => command.includes('vd_appuninstall')));
});

test('a mismatch can be solved by reinstalling the marketplace app', async t => {
    const { client } = await setUpMarket(t, {}, [{ file: 'Brew.wgt', name: 'Brew', packageId: PACKAGE_ID }]);
    await client.connect();
    client.send(Events.InstallPackage, { marketFile: 'Brew.wgt' });
    assert.strictEqual((await client.result()).payload.code, 'AUTHOR_CERT_MISMATCH');
    await client.next(Events.JobState);
    client.send(Events.UninstallPackage, { packageId: PACKAGE_ID, reinstall: true });
    const job = await client.next(Events.JobState);
    assert.strictEqual(job.kind, 'reinstall');
    assert.strictEqual(job.marketFile, 'Brew.wgt');
    assert.strictEqual((await client.result()).payload.response, 0);
});

test('refuses unknown, changed and too new marketplace files without touching the TV', async t => {
    const { client, tv, log } = await setUpMarket(t, { tizen: '6.0' }, [
        { file: 'Changed.wgt', name: 'Changed', served: Buffer.from('something else') },
        { file: 'New.wgt', name: 'New', requires: '6.5' }
    ]);
    await client.connect();
    for (const [marketFile, code] of [
        ['Missing.wgt', 'MARKET_FILE_UNKNOWN'], ['../key.pem', 'MARKET_FILE_UNKNOWN'], [null, 'MARKET_FILE_UNKNOWN'],
        ['Changed.wgt', 'MARKET_HASH_MISMATCH'], ['New.wgt', 'TV_VERSION_UNSUPPORTED']
    ]) {
        client.send(Events.InstallPackage, { marketFile });
        assert.strictEqual((await client.result()).payload.code, code, String(marketFile));
    }
    assert.deepStrictEqual(installs(tv), []);
    assert.deepStrictEqual(Object.keys(tv.files), []);
    assert.doesNotMatch(log(), /STUB request .*New\.wgt/);
});

test('downloads stop at the size limit, also after a redirect', async t => {
    const server = http.createServer((req, res) => {
        if (req.url === '/moved') return res.writeHead(302, { location: '/file' }).end();
        res.end(Buffer.alloc(200000));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const address = `http://127.0.0.1:${server.address().port}/moved`;
    await assert.rejects(request(address, 5000, 199999), { code: 'RESPONSE_TOO_LARGE' });
    assert.strictEqual((await (await request(address, 5000, 200000)).buffer()).length, 200000);
    assert.strictEqual((await (await request(address, 5000)).buffer()).length, 200000);
});

const CONFIG_ON_TV = '/home/owner/share/tizenbrewInstallerConfig.json';

async function installInstaller(t, tvOptions, env, prepare) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-release-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    fs.writeFileSync(path.join(folder, 'key.pem'), 'unused');
    fs.writeFileSync(path.join(folder, 'Installer.wgt'), Buffer.from(await createWgt('xvvl3S1bTI'), 'base64'));
    fs.writeFileSync(path.join(folder, 'latest'), JSON.stringify({ assets: [{ name: 'Installer.wgt', browser_download_url: 'https://github.com/x/Installer.wgt' }] }));
    const context = await setUp(t, tvOptions, Object.assign({ STUB_MARKET: folder, NODE_OPTIONS: REQUIRE }, env));
    writeConfig(context.home, createConfig());
    await context.client.connect();
    if (prepare) await prepare(context);
    context.client.send(Events.InstallPackage, { url: 'reisxd/TizenBrewInstaller' });
    context.outcome = await context.client.result();
    return context;
}

test('a TV that refuses the certificate still gets the installer, with a notice', async t => {
    const { client, tv, outcome, log } = await installInstaller(t, { tizen: '7.0', mode: 'packages-only' });
    assert.strictEqual(outcome.payload.response, 0);
    assert.strictEqual(outcome.payload.notice, 'CERTIFICATE_NOT_COPIED');
    assert.strictEqual(outcome.statuses[outcome.statuses.length - 1], 'installed');
    assert.ok(!tv.files[CONFIG_ON_TV]);
    assert.match(log(), /certificate was not copied to the TV: \[FILE_TRANSFER_FAILED\]/);
    assert.deepStrictEqual((await client.next(Events.JobState)).result, { ok: true, notice: 'CERTIFICATE_NOT_COPIED' });
    // The notice belongs to that job only.
    client.send(Events.InstallFile, await createWgt('OtherApp01'));
    const next = await client.result();
    assert.strictEqual(next.payload.response, 0);
    assert.strictEqual(next.payload.notice, undefined);
});

test('the installer on the TV gets the certificate when the TV needs and accepts it', async t => {
    const signed = await installInstaller(t, { tizen: '7.0' });
    assert.strictEqual(signed.outcome.payload.response, 0);
    assert.strictEqual(signed.outcome.payload.notice, undefined);
    assert.ok(signed.tv.files[CONFIG_ON_TV]);
    const older = await installInstaller(t, { tizen: '6.0' });
    assert.strictEqual(older.outcome.payload.response, 0);
    assert.ok(!older.tv.files[CONFIG_ON_TV]);
});

test('the certificate does not leave this computer once a phone was let in', async t => {
    // The guest may have connected a device that only pretends to be a TV.
    const { tv, outcome } = await installInstaller(t, { tizen: '7.0' }, { TBI_PHONE_HOST: '127.0.0.1', TBI_PHONE_PORT: '18393' }, async ({ client }) => {
        client.send(Events.PhoneAccess, { active: true });
        const { address, pin } = await until(() => client.events.map(event => event.type === Events.PhoneAccess && event.payload.active && event.payload).filter(Boolean)[0], 'phone access');
        const origin = address.replace(/\/$/, '');
        const entered = await fetch(`${origin}/pin`, { method: 'POST', body: new URLSearchParams({ pin }), redirect: 'manual' });
        const phone = new WebSocket(origin.replace('http', 'ws'), { origin, headers: { cookie: entered.headers.get('set-cookie').split(';')[0] } });
        await new Promise((resolve, reject) => { phone.on('open', resolve); phone.on('error', reject); });
        phone.terminate();
        client.send(Events.PhoneAccess, { active: false });
    });
    assert.deepStrictEqual([outcome.payload.response, outcome.payload.notice], [0, 'CERTIFICATE_NOT_COPIED']);
    assert.ok(!tv.files[CONFIG_ON_TV]);
});

test('installs a queue of apps and goes on after a refused one', async t => {
    const { client, tv } = await setUpMarket(t, {}, [
        { file: 'One.wgt', name: 'One', packageId: 'MarketApp1' }, { file: 'Brew.wgt', name: 'Brew', packageId: PACKAGE_ID }, { file: 'Two.wgt', name: 'Two', packageId: 'MarketApp2' }
    ]);
    await client.connect();
    client.send(Events.InstallQueue, { action: 'add', files: ['One.wgt', 'Brew.wgt', 'Missing.wgt', 'Two.wgt'].map(file => ({ file, label: file })) });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await client.result()).payload.code || 'ok');
    assert.deepStrictEqual(codes, ['ok', 'AUTHOR_CERT_MISMATCH', 'MARKET_FILE_UNKNOWN', 'ok']);
    const { items, paused } = await client.next(Events.InstallQueue);
    assert.deepStrictEqual(items.map(item => item.state), ['done', 'failed', 'failed', 'done']);
    assert.strictEqual(paused, null);
    assert.strictEqual(tv.installed.MarketApp2, 'current');

    // The installed files are known, so they are offered neither as an update nor for another package.
    client.send(Events.MyApps);
    const { apps, updatesKnown } = await client.next(Events.MyApps);
    const one = apps.filter(app => app.packageId === 'MarketApp1')[0];
    assert.deepStrictEqual([one.source, one.update], ['market', null]);
    assert.strictEqual(updatesKnown, true);
});

test('a marketplace app that was installed from a file gets its updates', async t => {
    const { client } = await setUpMarket(t, {}, [{ file: 'App.wgt', name: 'My App', version: '1.2.0' }]);
    await client.connect();
    const installAndList = async data => {
        client.send(Events.InstallFile, { data, label: 'downloaded.wgt' });
        assert.strictEqual((await client.result()).payload.response, 0);
        client.send(Events.MyApps);
        return (await client.next(Events.MyApps)).apps.filter(app => app.packageId === 'MarketApp1')[0];
    };
    const older = Buffer.from(await createWgt('MarketApp1'), 'base64');
    older.writeUInt16LE(older.readUInt16LE(10) ^ 1, 10);
    assert.deepStrictEqual((await installAndList(older.toString('base64'))).update, { marketFile: 'App.wgt', version: '1.2.0' });
    client.send(Events.InstallPackage, { marketFile: 'App.wgt' });
    assert.strictEqual((await client.result()).payload.response, 0);
    client.send(Events.MyApps);
    assert.strictEqual((await client.next(Events.MyApps)).apps.filter(app => app.packageId === 'MarketApp1')[0].update, null);
    // The same file as the one of the marketplace, although the number inside it is lower.
    const same = fs.readFileSync(path.join(marketFolder, 'App.wgt')).toString('base64');
    assert.strictEqual((await installAndList(same)).update, null);
});

// Every repository gets the same "latest" release from the stub, with one package.
async function addRelease(folder, packageId, change) {
    const content = Buffer.from(await createWgt(packageId), 'base64');
    fs.writeFileSync(path.join(folder, 'Release.tpk'), content);
    const digest = `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`;
    const asset = Object.assign({ name: 'Release.tpk', digest, browser_download_url: 'https://github.com/x/y/releases/download/v1/Release.tpk' }, change);
    fs.writeFileSync(path.join(folder, 'latest'), JSON.stringify({ tag_name: 'v1.0.0', assets: [{ name: 'SHA256SUMS.txt' }, asset] }));
}

test('the bundle is installed from GitHub through the queue', async t => {
    const { client, tv } = await setUpMarket(t, { tizen: '6.5' }, [{ file: 'App.wgt', name: 'App', packageId: 'MarketApp1' }]);
    await addRelease(marketFolder, 'BundleApp1');
    await client.connect();
    client.send(Events.InstallQueue, { action: 'add', files: [
        { file: 'OpenstreamCo/Vibelight-for-Tizen', label: 'Vibelight' }, { file: 'stremio-origin/tizen', label: 'Stremio Origin' }, { file: 'App.wgt', label: 'App' }
    ] });
    let state;
    do state = await client.next(Events.InstallQueue); while (state.items.some(item => item.state === 'waiting' || item.state === 'running'));
    // Vibelight needs Tizen 7. The others still go on.
    assert.deepStrictEqual(state.items.map(item => [item.label, item.state, item.error && item.error.code]),
        [['Vibelight', 'failed', 'TV_VERSION_UNSUPPORTED'], ['Stremio Origin', 'done', null], ['App', 'done', null]]);
    assert.deepStrictEqual(installs(tv).map(command => /vd_appinstall (\S+)/.exec(command)[1]), ['BundleApp1', 'MarketApp1']);
});

test('a file from GitHub that does not match its hash is not installed', async t => {
    const { client, tv } = await setUpMarket(t, { tizen: '6.5' }, [{ file: 'App.wgt', name: 'App' }]);
    await addRelease(marketFolder, 'BundleApp1', { digest: `sha256:${'0'.repeat(64)}` });
    await client.connect();
    client.send(Events.InstallPackage, { url: 'owner/app' });
    const { payload } = await client.result();
    assert.strictEqual(payload.code, 'DOWNLOAD_FAILED');
    assert.strictEqual(installs(tv).length, 0);
});
