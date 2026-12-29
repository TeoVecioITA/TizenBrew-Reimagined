"use strict";

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMarketplace, isTooNew, openSnapshot, readSources } = require('../utils/Marketplace.js');
const { MARKETPLACE_PUBLIC_KEY, MARKETPLACE_KEY_FINGERPRINT } = require('../utils/marketplaceKey.js');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const START = Date.UTC(2026, 11, 28, 12);
const SNAPSHOT_URL = 'https://apps2samsung.com/catalog/resolved.json.signed';
const RELEASES = 'https://github.com/Apps2Samsung/tizen-community-packages/releases/download/';

const createKey = () => crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});
const key = createKey();
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const contentOf = file => Buffer.from(`content of ${file}`);

function sign(payload, privateKey) {
    const bytes = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
    const signature = crypto.createSign('RSA-SHA256').update(bytes).sign(privateKey || key.privateKey, 'base64');
    return Buffer.concat([Buffer.from(`${signature}\n`), bytes]);
}

// `asset` changes the entry of the file in the release, `asset: null` leaves it out.
function snapshot(apps, options) {
    options = options || {};
    const assets = [];
    const entries = apps.map(app => {
        const entry = Object.assign({
            name: app.file, description: 'A test app.', category: 'games', group: null, variant: 'Standard',
            repo: 'owner/app', host: 'github', added: '2026-10-01'
        }, app);
        delete entry.asset;
        if (app.asset !== null) {
            assets.push(Object.assign({
                name: app.file,
                browser_download_url: `${RELEASES}community-1/${app.file}`,
                size: contentOf(app.file).length,
                digest: `sha256:${sha256(contentOf(app.file))}`,
                package_version: '1.0.0',
                package_id: 'AbCdE12345',
                required_version: '3.0'
            }, app.asset));
        }
        return entry;
    });
    return {
        schemaVersion: 1,
        generatedAt: new Date(options.time === undefined ? START : options.time).toISOString(),
        providers: [
            { id: 'somebody-else', releases: [{ assets: [] }], catalog: { schemaVersion: 1, apps: [] } },
            {
                id: 'tizen-community',
                releases: [{ tag_name: 'community-1', assets }],
                catalog: Object.assign({
                    schemaVersion: 1,
                    categories: { games: 'Games', media: 'Media', other: 'Other' },
                    category_colors: { games: '#7048E8', media: 'red' },
                    apps: entries,
                    removed: []
                }, options.catalog)
            }
        ]
    };
}

const SIMPLE = [{ file: 'Game.wgt', name: 'Game' }];

function setup(options) {
    const world = Object.assign({ time: START, body: sign(snapshot(SIMPLE)), files: {}, calls: [], logs: [] }, options);
    world.request = async url => {
        world.calls.push(url);
        const answer = url === SNAPSHOT_URL ? world.body : world.files[url];
        if (answer instanceof Error) throw answer;
        if (typeof answer === 'number' || answer === undefined) return { ok: false, status: answer || 404 };
        return { ok: true, status: 200, buffer: async () => answer };
    };
    world.create = () => createMarketplace({
        request: world.request,
        secureRequest: world.secureRequest,
        cacheDir: world.cacheDir,
        now: () => world.time,
        log: (level, message) => world.logs.push(`${level} ${message}`),
        publicKey: world.publicKey || key.publicKey
    });
    world.market = world.create();
    return world;
}

function temporaryFolder(t) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-market-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    return folder;
}

const offline = () => Object.assign(new Error('getaddrinfo ENOTFOUND apps2samsung.com'), { code: 'ENOTFOUND' });
const code = expected => error => {
    assert.strictEqual(error.installerCode, expected, error.stack);
    return true;
};
const catalogOf = async (apps, options, query) => setup({ body: sign(snapshot(apps, options)) }).market.getCatalog(query);

test('the pinned key has the published fingerprint', () => {
    const der = Buffer.from(MARKETPLACE_PUBLIC_KEY.replace(/-----[^-]+-----|\s/g, ''), 'base64');
    assert.strictEqual(sha256(der), MARKETPLACE_KEY_FINGERPRINT);
    assert.strictEqual(MARKETPLACE_KEY_FINGERPRINT, 'b4def3a962e321e60663a96f6c31b21e29151dca4caf1e223193b9a005c0cbd6');
});

test('the pinned key is the default', async () => {
    const world = setup();
    const market = createMarketplace({ request: world.request, now: () => START });
    await assert.rejects(market.getCatalog(), code('MARKET_INVALID'));
});

test('tells about when an app was updated', async () => {
    const app = (file, added, release) => ({ file, name: file, added, asset: { browser_download_url: `https://github.com/Apps2Samsung/tizen-community-packages/releases/download/community-${release}/${file}` } });
    const { apps } = await catalogOf([app('Old.wgt', '2026-01-05', 7), app('New.wgt', '2026-11-20', 90), app('Kept.wgt', '2026-01-02', 5), app('Changed.wgt', '2026-01-03', 100)]);
    assert.deepStrictEqual(apps.map(item => [item.name, item.updated]), [['Changed.wgt', '2026-11-20'], ['Kept.wgt', '2026-01-02'], ['New.wgt', '2026-11-20'], ['Old.wgt', '2026-01-05']]);
});

test('returns the catalog in the agreed format', async () => {
    const icon = 'https://apps2samsung.com/catalog/icons/abc.png';
    const preview = 'https://raw.githubusercontent.com/owner/app/main/a%20b.png?raw=1';
    const result = await catalogOf([{
        file: 'Game.wgt', name: 'Game', flags: ['root', 'new-flag', 'root', 5], preview_image: preview,
        moved_to: { url: 'https://example.com' }, beta: { file: 'Game.wgt.beta' }, asset: { icon }
    }], {}, { tvVersion: '6.0' });
    assert.deepStrictEqual(result, {
        generatedAt: '2026-12-28T12:00:00.000Z',
        stale: false,
        tvVersion: '6.0',
        categories: [
            { id: 'games', name: 'Games', color: '#7048E8' },
            { id: 'media', name: 'Media', color: '#868E96' },
            { id: 'other', name: 'Other', color: '#868E96' }
        ],
        apps: [{
            id: 'Game.wgt', name: 'Game', description: 'A test app.', category: 'games',
            repoUrl: 'https://github.com/owner/app', added: '2026-10-01', updated: '2026-10-01', icon, previewImage: preview,
            variants: [{
                file: 'Game.wgt', label: 'Standard', description: 'A test app.', repoUrl: 'https://github.com/owner/app', version: '1.0.0', size: contentOf('Game.wgt').length,
                requiredVersion: '3.0', flags: ['root', 'new-flag'], packageId: 'AbCdE12345',
                installable: true, blockedReason: null
            }]
        }]
    });
});

test('refuses changed, unsigned and foreign snapshots', async () => {
    const good = sign(snapshot(SIMPLE));
    const changed = Buffer.from(good);
    changed[changed.length - 5] ^= 1;
    const payload = good.subarray(good.indexOf(10) + 1);
    const cases = [
        changed,
        payload,
        Buffer.concat([Buffer.from('\n'), payload]),
        Buffer.concat([Buffer.from('AAAA\n'), payload]),
        Buffer.concat([good, Buffer.from('\n')]),
        sign(snapshot(SIMPLE), createKey().privateKey),
        Buffer.from('<html>Sign in to this network</html>'),
        Buffer.alloc(0)
    ];
    for (const body of cases) await assert.rejects(setup({ body }).market.getCatalog(), code('MARKET_INVALID'));
});

test('refuses signed data in an unknown or broken format', async () => {
    const version2 = Object.assign(snapshot(SIMPLE), { schemaVersion: 2 });
    const noProvider = Object.assign(snapshot(SIMPLE), { providers: [] });
    const noDate = Object.assign(snapshot(SIMPLE), { generatedAt: 'yesterday' });
    const bodies = [version2, noProvider, noDate, snapshot(SIMPLE, { catalog: { schemaVersion: 2 } }), snapshot([]), 'null', '{'];
    for (const body of bodies) await assert.rejects(setup({ body: sign(body) }).market.getCatalog(), code('MARKET_INVALID'));
});

test('accepts snapshots up to 7 days old and 1 hour in the future', async () => {
    const at = time => catalogOf(SIMPLE, { time });
    assert.strictEqual((await at(START - 7 * DAY)).stale, true);
    assert.strictEqual((await at(START - 23 * HOUR)).stale, false);
    await at(START + HOUR);
    await assert.rejects(at(START - 7 * DAY - 1000), code('MARKET_INVALID'));
    await assert.rejects(at(START + HOUR + 1000), code('MARKET_INVALID'));
});

test('reads dates with seven decimals and a time zone', async () => {
    const body = sign(Object.assign(snapshot(SIMPLE), { generatedAt: '2026-12-28T13:07:08.5949887+02:00' }));
    assert.strictEqual((await setup({ body }).market.getCatalog()).generatedAt, '2026-12-28T11:07:08.594Z');
});

test('downloads at most once in 30 minutes, also on refresh and for parallel requests', async () => {
    const world = setup();
    await Promise.all([world.market.getCatalog(), world.market.getCatalog({ refresh: true }), world.market.resolveFile('Game.wgt')]);
    world.time += 29 * MINUTE;
    await world.market.getCatalog({ refresh: true });
    assert.strictEqual(world.calls.length, 1);
    world.time += MINUTE;
    await world.market.getCatalog();
    assert.strictEqual(world.calls.length, 2);
});

test('never goes back to an older snapshot, also after a restart', async t => {
    const world = setup({ cacheDir: temporaryFolder(t) });
    await world.market.getCatalog();
    world.body = sign(snapshot([{ file: 'Old.wgt' }], { time: START - HOUR }));
    for (const market of [world.market, world.create()]) {
        world.time += 31 * MINUTE;
        const result = await market.getCatalog();
        assert.strictEqual(result.stale, true);
        assert.deepStrictEqual(result.apps.map(app => app.id), ['Game.wgt']);
    }
    assert.strictEqual(world.calls.length, 3);
});

test('serves the stored copy when offline until it is 7 days old', async t => {
    const world = setup({ cacheDir: path.join(temporaryFolder(t), 'new', 'market') });
    await world.market.getCatalog();
    assert.deepStrictEqual(fs.readdirSync(world.cacheDir), ['resolved.json.signed']);
    assert.deepStrictEqual(fs.readFileSync(path.join(world.cacheDir, 'resolved.json.signed')), world.body);
    const cacheFile = path.join(world.cacheDir, 'resolved.json.signed');
    fs.utimesSync(cacheFile, START / 1000, START / 1000);

    world.body = offline();
    world.time += 10 * MINUTE;
    assert.strictEqual((await world.create().getCatalog()).stale, false);
    assert.strictEqual(world.calls.length, 1);

    world.time = START + 2 * DAY;
    const market = world.create();
    assert.strictEqual((await market.getCatalog()).stale, true);
    await market.resolveFile('Game.wgt');
    assert.strictEqual(world.calls.length, 2);
    await market.getCatalog({ refresh: true });
    assert.strictEqual(world.calls.length, 3);

    world.time = START + 7 * DAY + 1000;
    await assert.rejects(market.getCatalog(), code('MARKET_UNAVAILABLE'));
    await assert.rejects(market.resolveFile('Game.wgt'), code('MARKET_UNAVAILABLE'));
});

test('verifies the stored copy again', async t => {
    const world = setup({ cacheDir: temporaryFolder(t) });
    await world.market.getCatalog();
    const cacheFile = path.join(world.cacheDir, 'resolved.json.signed');
    const stored = fs.readFileSync(cacheFile);
    stored[stored.length - 5] ^= 1;
    fs.writeFileSync(cacheFile, stored);
    world.body = offline();
    await assert.rejects(world.create().getCatalog(), code('MARKET_UNAVAILABLE'));
    assert.match(world.logs.join('\n'), /stored marketplace catalog was ignored/);
});

test('works without a usable cache folder', async t => {
    const blocked = path.join(temporaryFolder(t), 'file');
    fs.writeFileSync(blocked, '');
    const world = setup({ cacheDir: path.join(blocked, 'market') });
    assert.strictEqual((await world.market.getCatalog()).apps.length, 1);
    assert.match(world.logs.join('\n'), /could not be stored/);
});

test('reports server errors and recovers', async () => {
    const world = setup({ body: 503 });
    await assert.rejects(world.market.getCatalog(), error => code('MARKET_UNAVAILABLE')(error) && error.context.httpStatus === 503);
    world.body = sign(snapshot(SIMPLE));
    await assert.rejects(world.market.getCatalog({ refresh: true }), code('MARKET_UNAVAILABLE'));
    assert.strictEqual(world.calls.length, 1);
    world.time += MINUTE;
    assert.strictEqual((await world.market.getCatalog()).stale, false);

    const disconnected = setup({ body: offline() });
    await assert.rejects(disconnected.market.getCatalog(), code('MARKET_UNAVAILABLE'));
    disconnected.body = sign(snapshot(SIMPLE));
    await disconnected.market.getCatalog();
});

test('groups variants and uses the earliest date', async () => {
    const apps = [
        { file: 'b.wgt', name: 'beta app' },
        { file: 'Duo-tizen6.tpk', name: 'Duo', group: 'Duo', variant: 'Tizen 6: 2021 TVs', added: '2026-12-20', asset: { required_version: '6.0' } },
        { file: 'Duo-tizen65.tpk', name: 'Duo', group: 'Duo', variant: 'Tizen 6.5 to 9', added: '2026-12-01', asset: { required_version: '6.5' } },
        { file: 'Duo.tpk', name: 'Duo X', group: 'Duo', variant: 'Tizen 10', added: undefined, asset: { required_version: '10' } },
        { file: 'a.wgt', name: 'Alpha', added: undefined }
    ];
    const first = async tvVersion => {
        const result = await catalogOf(apps, {}, { tvVersion });
        assert.deepStrictEqual(result.apps.map(app => app.name), ['Alpha', 'beta app', 'Duo']);
        const group = result.apps[2];
        assert.strictEqual(group.id, 'Duo');
        assert.strictEqual(group.added, '2026-12-01');
        assert.strictEqual(group.variants.length, 3);
        assert.strictEqual(result.apps[0].added, null);
        return group.variants[0].file;
    };
    assert.strictEqual(await first('6.0'), 'Duo-tizen6.tpk');
    assert.strictEqual(await first('8.0'), 'Duo-tizen65.tpk');
    assert.strictEqual(await first('10.0'), 'Duo.tpk');
    assert.strictEqual(await first(null), 'Duo-tizen6.tpk');
});

test('keeps the project of each variant when a group mixes projects', async () => {
    const result = await catalogOf([
        { file: 'Fork.wgt', group: 'Moon', repo: 'someone/fork', description: 'A fork.', added: '2026-12-01' },
        { file: 'Moon.wgt', group: 'Moon', repo: 'original/moon', description: 'The original.' }
    ]);
    assert.strictEqual(result.apps[0].repoUrl, 'https://github.com/original/moon');
    assert.deepStrictEqual(result.apps[0].variants.map(variant => [variant.repoUrl, variant.description]), [
        ['https://github.com/original/moon', 'The original.'], ['https://github.com/someone/fork', 'A fork.']
    ]);
});

test('puts the likely variant first', async () => {
    const first = async (tvVersion, variants) => {
        const apps = variants.map(variant => Object.assign({ group: 'App' }, variant));
        return (await catalogOf(apps, {}, { tvVersion })).apps[0].variants[0].file;
    };
    const doom = [{ file: 'Doom-tizen55.wgt', variant: 'Tizen 5.5' }, { file: 'Doom.wgt', variant: 'Tizen 6+' }];
    assert.strictEqual(await first('5.5', doom), 'Doom-tizen55.wgt');
    assert.strictEqual(await first('8.0', doom), 'Doom.wgt');
    const range = [{ file: 'New.wgt', variant: 'Tizen 8\u20139' }, { file: 'Old-build.wgt', variant: 'Tizen 5.5\u20137' }];
    assert.strictEqual(await first('7.0', range), 'Old-build.wgt');
    assert.strictEqual(await first('9.0', range), 'New.wgt');
    assert.strictEqual(await first('7.0', [{ file: 'A.tpk', variant: 'SSH (Root)' }, { file: 'Ab.tpk', variant: 'SSH (User), no root' }]), 'Ab.tpk');
    assert.strictEqual(await first('7.0', [{ file: 'A.tpk', variant: '2. App' }, { file: 'Host.tpk', variant: '1. Host (install first)' }]), 'Host.tpk');
    assert.strictEqual(await first('7.0', [{ file: 'A.wgt', repo: 'x/fork', added: '2026-12-01' }, { file: 'Original.wgt' }]), 'Original.wgt');
});

test('leaves out adult and removed apps and blocks apps that need settings', async () => {
    const settings = required => ({ file: 'config.js', fields: [{ key: 'a', required: false }, { key: 'url', required }] });
    const apps = [
        { file: 'Adult.wgt', adult: true }, { file: 'Odd.wgt', adult: 'yes' }, { file: 'Gone.wgt' },
        { file: 'Needs.wgt', user_settings: settings(true) }, { file: 'Unclear.wgt', user_settings: settings(undefined) },
        { file: 'Optional.wgt', user_settings: settings(false) }
    ];
    const world = setup({ body: sign(snapshot(apps, { catalog: { removed: [{ name: 'Gone', files: ['Gone.wgt'] }] } })) });
    const result = await world.market.getCatalog();
    const states = result.apps.map(app => [app.id, app.variants[0].installable, app.variants[0].blockedReason]);
    assert.deepStrictEqual(states, [
        ['Needs.wgt', false, 'needs-settings'], ['Odd.wgt', true, null],
        ['Optional.wgt', true, null], ['Unclear.wgt', false, 'needs-settings']
    ]);
    for (const file of ['Adult.wgt', 'Gone.wgt', 'Needs.wgt']) {
        await assert.rejects(world.market.resolveFile(file), code('MARKET_FILE_UNKNOWN'));
    }
});

test('leaves out files with unsafe names, addresses or hashes', async () => {
    const url = value => ({ browser_download_url: value });
    const bad = [
        { file: '../evil.wgt' }, { file: 'a\\b.wgt' }, { file: '.hidden.wgt' }, { file: 'tool.exe' }, { file: 'a.wgt.beta' }, { file: 5 },
        { file: 'u1.wgt', asset: url('https://example.com/u1.wgt') },
        { file: 'u2.wgt', asset: url(`${RELEASES.replace('https', 'http')}community-1/u2.wgt`) },
        { file: 'u3.wgt', asset: url(`${RELEASES}../../../../other/repo/u3.wgt`) },
        { file: 'u4.wgt', asset: url(`${RELEASES}community-1/other.wgt`) },
        { file: 'u5.wgt', asset: url(`${RELEASES}community-1/u5.wgt?x=1`) },
        { file: 'u6.wgt', asset: url(`https://github.com@example.com/${RELEASES.slice(19)}community-1/u6.wgt`) },
        { file: 'h1.wgt', asset: { digest: 'sha256:abc' } }, { file: 'h2.wgt', asset: { digest: undefined } },
        { file: 's1.wgt', asset: { size: 0 } }, { file: 's2.wgt', asset: { size: '12' } },
        { file: 'missing.wgt', asset: null },
        { file: 'r1.wgt', repo: 'owner/..' }, { file: 'r2.wgt', repo: 'owner' }, { file: 'r3.wgt', repo: 'a/b?c' },
        { file: 'r4.wgt', host: 'example.com' }, { file: 'r5.wgt', host: 'constructor' }
    ];
    const world = setup({ body: sign(snapshot(bad.concat({ file: 'Good.wgt' }))) });
    assert.deepStrictEqual((await world.market.getCatalog()).apps.map(app => app.id), ['Good.wgt']);
    assert.match(world.logs.join('\n'), new RegExp(`${bad.length} marketplace entries were left out`));
});

test('drops unsafe optional values but keeps the app', async () => {
    const asset = values => ({ asset: values });
    const result = await catalogOf([
        Object.assign({ file: 'a.wgt', preview_image: 'http://example.com/a.png', category: 'unknown', added: 'today' }, asset({ icon: 'https://example.com/a.png', package_id: '../x', required_version: 'new' })),
        Object.assign({ file: 'b.wgt', preview_image: 'javascript:alert(1)', name: 'b\nb\u202e' }, asset({ icon: 'https://apps2samsung.com.example.com/a.png' })),
        Object.assign({ file: 'c.wgt', preview_image: 'https://user@example.com/a.png', host: 'gitlab', repo: 'group/sub/app' }, asset({ icon: 'https://apps2samsung.com/../a.png' }))
    ], { catalog: { categories: undefined, category_colors: undefined, removed: undefined } });
    assert.deepStrictEqual(result.categories, [{ id: 'other', name: 'Other', color: '#868E96' }]);
    result.apps.forEach(app => {
        assert.strictEqual(app.icon, null);
        assert.strictEqual(app.previewImage, null);
        assert.strictEqual(app.category, 'other');
    });
    assert.strictEqual(result.apps[0].variants[0].packageId, null);
    assert.strictEqual(result.apps[0].variants[0].requiredVersion, null);
    assert.strictEqual(result.apps[0].added, null);
    assert.strictEqual(result.apps[1].name, 'b b');
    assert.strictEqual(result.apps[2].repoUrl, 'https://gitlab.com/group/sub/app');
});

test('resolves files of the catalog only', async () => {
    const apps = [{ file: 'A.wgt', group: 'Duo', variant: 'Lite' }, { file: 'B.wgt', group: 'Duo', variant: 'Full' }, { file: 'C.wgt', name: 'Solo', group: 'Solo' }];
    const world = setup({ body: sign(snapshot(apps)) });
    assert.deepStrictEqual(await world.market.resolveFile('A.wgt'), {
        file: 'A.wgt', name: 'Duo', label: 'Duo - Lite', version: '1.0.0', size: contentOf('A.wgt').length,
        sha256: sha256(contentOf('A.wgt')), requiredVersion: '3.0', url: `${RELEASES}community-1/A.wgt`
    });
    assert.strictEqual((await world.market.resolveFile('C.wgt')).label, 'Solo');
    for (const file of ['Other.wgt', '../A.wgt', '__proto__', '', undefined, null, { file: 'A.wgt' }, ['A.wgt']]) {
        await assert.rejects(world.market.resolveFile(file), code('MARKET_FILE_UNKNOWN'));
        await assert.rejects(world.market.download(file), code('MARKET_FILE_UNKNOWN'));
    }
});

test('downloads a file only when size and hash match', async () => {
    const url = `${RELEASES}community-1/Game.wgt`;
    const world = setup();
    world.files[url] = contentOf('Game.wgt');
    assert.deepStrictEqual(await world.market.download('Game.wgt'), contentOf('Game.wgt'));

    const sameSize = contentOf('Game.wgt');
    sameSize[0] ^= 1;
    for (const wrong of [sameSize, contentOf('Game.wgt').subarray(1), Buffer.alloc(0)]) {
        world.files[url] = wrong;
        await assert.rejects(world.market.download('Game.wgt'), error => code('MARKET_HASH_MISMATCH')(error) && error.context.marketFile === 'Game.wgt');
    }
    world.files[url] = 404;
    await assert.rejects(world.market.download('Game.wgt'), error => code('DOWNLOAD_FAILED')(error) && error.context.httpStatus === 404);
    world.files[url] = offline();
    await assert.rejects(world.market.download('Game.wgt'), code('NETWORK_OFFLINE'));
    world.files[url] = new Error('Request timed out after 60000 ms.');
    await assert.rejects(world.market.download('Game.wgt'), code('DOWNLOAD_FAILED'));
});

test('compares Tizen versions as numbers', () => {
    assert.strictEqual(isTooNew('10.0', '9.0'), true);
    assert.strictEqual(isTooNew('6.5', '6.0'), true);
    assert.strictEqual(isTooNew('6', '6.0'), false);
    assert.strictEqual(isTooNew('6.0', '10.0'), false);
    assert.strictEqual(isTooNew('6.0.1', '6'), true);
    assert.strictEqual(isTooNew('9.0', null), false);
    assert.strictEqual(isTooNew(null, '6.0'), false);
    assert.strictEqual(isTooNew('9.0', 'unknown'), false);
});

const PROJECT = 'https://raw.githubusercontent.com/TeoVecioITA/TizenBrew-Reimagined/main/marketplace/';
const PLAYER = { file: 'Player.wgt', name: 'Player', variant: 'Player', asset: { package_id: 'PlayerTV01', required_version: '6.0' } };
const other = values => Object.assign({
    file: 'player.wgt', name: 'Player', description: 'From its own project.', category: 'media', group: 'Player', variant: 'Tizen 6 and newer', repo: 'maker/player', host: 'github',
    version: '2.0.0', package_id: 'PlayerTV01', required_version: '6.0', added: '2026-12-01', updated: '2026-12-20', icon: 'https://example.com/a.png',
    download_url: 'https://github.com/maker/player/releases/download/v2.0.0/player.wgt', size: 10, sha256: 'a'.repeat(64)
}, values);

// The answers of the project folder on GitHub. What is missing answers with 404.
function withProject(options, project) {
    const calls = [];
    const world = setup(Object.assign({
        secureRequest: async url => {
            calls.push(url.replace(PROJECT, ''));
            const answer = project[url.replace(PROJECT, '')];
            if (answer instanceof Error) throw answer;
            return answer === undefined ? { ok: false, status: 404 } : { ok: true, status: 200, buffer: async () => answer };
        }
    }, options));
    return Object.assign(world, { project, projectCalls: calls });
}
const sourcesOf = apps => Buffer.from(JSON.stringify({ schemaVersion: 1, apps }));

test('adds the apps of other sources and shows an app that is in both once', async () => {
    const old = other({ file: 'player-old.wgt', variant: 'Tizen 4 to 5.5', required_version: '4.0', download_url: 'https://github.com/maker/player/releases/download/v2.0.0/player-old.wgt', sha256: 'b'.repeat(64) });
    const alone = other({ file: 'alone.wgt', name: 'Alone', group: null, package_id: 'AloneTV001', category: 'unknown' });
    const world = withProject({ body: sign(snapshot([PLAYER])) }, { 'catalog.json': sourcesOf([other(), old, alone]) });
    const { apps } = await world.market.getCatalog({ tvVersion: '9.0' });
    assert.deepStrictEqual(apps.map(app => [app.id, app.category, app.variants.map(variant => [variant.file, variant.label])]), [
        ['alone.wgt', 'other', [['alone.wgt', 'Tizen 6 and newer']]],
        ['Player.wgt', 'games', [['Player.wgt', 'Tizen 6 and newer'], ['player-old.wgt', 'Tizen 4 to 5.5']]]
    ]);
    const older = (await world.market.getCatalog({ tvVersion: '5.0' })).apps[1];
    assert.strictEqual(older.id, 'Player.wgt');
    assert.strictEqual(older.variants[0].file, 'player-old.wgt');
    const target = await world.market.resolveFile('player-old.wgt');
    assert.strictEqual(target.label, 'Player - Tizen 4 to 5.5');
    assert.strictEqual(target.url, old.download_url);
    await assert.rejects(world.market.resolveFile('player.wgt'), code('MARKET_FILE_UNKNOWN'));
    assert.strictEqual((await world.market.listPackages()).filter(item => item.packageId === 'PlayerTV01').length, 2);
    assert.deepStrictEqual(world.projectCalls, ['catalog.json']);
});

test('shows the packages of another source together when the community has none', async () => {
    const old = other({ file: 'player-old.wgt', variant: 'Tizen 4 to 5.5', required_version: '4.0', sha256: 'b'.repeat(64) });
    const { apps } = await withProject({}, { 'catalog.json': sourcesOf([other(), old]) }).market.getCatalog();
    assert.deepStrictEqual(apps.map(app => [app.id, app.variants.length]), [['Game.wgt', 1], ['Player', 2]]);
});

test('leaves out files of other sources with unsafe addresses or hashes', () => {
    const urls = [
        'https://example.com/player.wgt', 'http://github.com/maker/player/releases/download/v2/player.wgt', 'https://github.com/maker/player/raw/main/player.wgt',
        'https://github.com/maker/player/releases/download/../player.wgt', 'https://github.com/maker/player/releases/download/%2e%2e/player.wgt',
        'https://github.com@example.com/maker/player/releases/download/v2/player.wgt', 'https://github.com/maker/player/releases/download/v2/player.exe', undefined
    ];
    const bad = urls.map((download_url, index) => other({ file: `u${index}.wgt`, download_url }))
        .concat(other({ file: 'h.wgt', sha256: 'abc' }), other({ file: 's.wgt', size: 0 }), other({ file: '../x.wgt' }), null, 'text');
    const { entries, skipped } = readSources({ schemaVersion: 1, apps: bad.concat(other(), other({ file: 'adult.wgt', adult: true })) });
    assert.deepStrictEqual(Array.from(entries.keys()), ['player.wgt']);
    assert.strictEqual(skipped, bad.length);
    [null, [], {}, { schemaVersion: 2, apps: [] }].forEach(list => assert.throws(() => readSources(list), code('MARKET_INVALID')));
});

test('works without the other sources', async () => {
    for (const answer of [undefined, offline(), Buffer.from('<html>'), Buffer.from('{}')]) {
        const result = await withProject({}, { 'catalog.json': answer }).market.getCatalog();
        assert.deepStrictEqual(result.apps.map(app => app.id), ['Game.wgt']);
        assert.strictEqual(result.stale, false);
    }
});

test('uses the backup of the project when the source is down, however old it is', async () => {
    const backup = sign(snapshot([{ file: 'Saved.wgt', name: 'Saved' }], { time: START - 60 * DAY }));
    for (const body of [offline(), 503, Buffer.from('<html>'), sign(snapshot(SIMPLE, { time: START - 90 * DAY }))]) {
        const world = withProject({ body }, { 'backup/tizen-community.json.signed': backup, 'catalog.json': sourcesOf([other()]) });
        const result = await world.market.getCatalog();
        assert.deepStrictEqual(result.apps.map(app => app.name), ['Player', 'Saved']);
        assert.strictEqual(result.stale, true);
        assert.strictEqual(result.generatedAt, new Date(START - 60 * DAY).toISOString());
        assert.strictEqual((await world.market.resolveFile('Saved.wgt')).name, 'Saved');
    }
});

test('goes back to the source when it answers again', async () => {
    const world = withProject({ body: offline() }, { 'backup/tizen-community.json.signed': sign(snapshot([{ file: 'Saved.wgt' }], { time: START - 10 * DAY })) });
    assert.strictEqual((await world.market.getCatalog()).stale, true);
    world.body = sign(snapshot(SIMPLE));
    world.time += 2 * MINUTE;
    const result = await world.market.getCatalog();
    assert.deepStrictEqual([result.stale, result.apps[0].id], [false, 'Game.wgt']);
});

test('refuses a changed backup and does not ask for one it does not need', async () => {
    const changed = sign(snapshot(SIMPLE), createKey().privateKey);
    const future = sign(snapshot(SIMPLE, { time: START + DAY }));
    for (const backup of [changed, future, undefined, offline()]) {
        await assert.rejects(withProject({ body: offline() }, { 'backup/tizen-community.json.signed': backup }).market.getCatalog(), code('MARKET_UNAVAILABLE'));
    }
    const world = withProject({}, {});
    await world.market.getCatalog();
    assert.deepStrictEqual(world.projectCalls, ['catalog.json']);
});

test('the marketplace folder of the project is valid', () => {
    const folder = path.join(__dirname, '..', '..', '..', '..', 'marketplace');
    const backup = openSnapshot(fs.readFileSync(path.join(folder, 'backup', 'tizen-community.json.signed')), MARKETPLACE_PUBLIC_KEY);
    assert.ok(backup.entries.size > 100);
    const list = JSON.parse(fs.readFileSync(path.join(folder, 'catalog.json'), 'utf8'));
    assert.strictEqual(readSources(list).skipped, 0);
    fs.readdirSync(path.join(folder, 'sources')).forEach(file => JSON.parse(fs.readFileSync(path.join(folder, 'sources', file), 'utf8')));
    const { findAsset, nameFile } = require(path.join(folder, 'build.js'));
    assert.strictEqual(nameFile('app', 'app-full-v*.wgt'), 'app-full.wgt');
    assert.strictEqual(nameFile('app', 'Player_*.wgt'), 'app-Player.wgt');
    const release = { tag_name: 'v2', assets: ['app-v2.wgt', 'app-full-v2.wgt', 'app-v2-android.apk'].map(name => ({ name })) };
    assert.strictEqual(findAsset(release, 'app-v*.wgt').name, 'app-v2.wgt');
    assert.throws(() => findAsset(release, 'app-*.wgt'), /2 files/);
    assert.throws(() => findAsset(release, 'other.wgt'), /no files/);
});
