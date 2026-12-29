"use strict";

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLibrary } = require('../utils/Library.js');
const { parseAppList, describeApps, compareVersions } = require('../utils/TvApps.js');
const { createUploads } = require('../utils/Uploads.js');
const { createInstallQueue } = require('../utils/InstallQueue.js');
const { describeSetup } = require('../utils/FinalCheck.js');
const { createUpdateCheck } = require('../utils/UpdateCheck.js');
const { hidePrivateData } = require('../utils/Diagnostics.js');

function openLibrary(t) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-library-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    const file = path.join(folder, 'a', 'b', 'library.json');
    fs.mkdirSync(path.join(folder, 'a'));
    return { file, open: () => createLibrary({ file }) };
}

test('a TV keeps its name and apps when its address changes', t => {
    const { open } = openLibrary(t);
    const library = open();
    // The first time it does not say who it is.
    const id = library.rememberTv('192.168.1.5', null).id;
    library.recordApp(id, { packageId: 'aaaaaaaaaa', version: '1.0' });
    library.renameTv(id, '  Living\nroom ');
    library.rememberTv('192.168.1.5', { id: 'uuid:1', name: '[TV] A', modelName: 'QE55' });
    assert.deepStrictEqual(library.getTvs().map(tv => [tv.id, tv.ip, tv.label, tv.name]), [['uuid:1', '192.168.1.5', 'Living room', '[TV] A']]);
    library.rememberTv('192.168.1.9', { id: 'uuid:1' });
    assert.strictEqual(library.moveTv('uuid:1', '192.168.1.10'), true);
    assert.strictEqual(library.moveTv('uuid:other', '192.168.1.11'), false);
    const again = open();
    assert.deepStrictEqual(again.getTvs().map(tv => [tv.ip, tv.model]), [['192.168.1.10', 'QE55']]);
    assert.strictEqual(again.getApps('uuid:1').aaaaaaaaaa.version, '1.0');
    // Another TV now has the address.
    again.rememberTv('192.168.1.10', { id: 'uuid:2' });
    assert.deepStrictEqual(again.getTvs().map(tv => tv.id), ['uuid:2']);
    assert.strictEqual(again.forgetTv('uuid:2'), true);
    assert.deepStrictEqual(open().getTvs(), []);
});

test('a damaged list is kept aside and replaced', t => {
    const { file, open } = openLibrary(t);
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '{"tvs": [');
    open().rememberTv('192.168.1.5', null);
    assert.ok(fs.existsSync(`${file}.damaged`));
    assert.strictEqual(open().getTvs().length, 1);
});

const RULE = '-'.repeat(93);
const block = (id, title, version, storeId, removable) => [RULE,
    `--------------app_id                                =${storeId}-------------`,
    `--------------app_title                             =${title}-------------`,
    `--------------app_version                           =${version}-------------`,
    '--------------install_date                          =2025-05-04 14:03:32-------------',
    `--------------app_tizen_id                          =${id}-------------`,
    `--------------is_removable                          =${removable}-------------`, RULE].join('\r\n');

const LIST = ['get app list...', 'apps count: 7',
    block('org.tizen.netflix-app', 'Netflix', '70.23', '3201907018807', 1), block('9Ur5IzDKqV.TizenYouTube', 'YouTube', '2.1', '111299001912', 0),
    block('xvvl3S1bvH.TizenBrew', '', '2.0.4', '', 1), block('Market0001.App', 'Old - name', '1.0.0', '', 1), block('Unknown001.App', '', '3', '', 1),
    block('io.github.owner.app', '', '0.1.0', '', 1), block('Twice00001.App', 'Fork', '1.0', '', 1), 'spend time for wascmd is [82]ms'].join('\r\n');

test('lists what was installed by hand, with the updates that exist', () => {
    const listed = parseAppList(LIST);
    assert.strictEqual(listed.length, 7);
    const entry = (file, packageId, version) => ({ file, packageId, version, name: file, sha256: `sha-${file}`, icon: null, installable: true });
    const catalog = [entry('Market.wgt', 'Market0001', '1.2.0'), entry('Native.tpk', 'io.github.owner.app', '0.1.0'), entry('A.wgt', 'Twice00001', '9'), entry('B.wgt', 'Twice00001', '8')];
    const releases = { 'reisxd/tizenbrew': { tag: 'v2.0.5' } };
    const describe = records => describeApps(listed, records, catalog, releases);
    const find = (apps, id) => apps.filter(app => app.packageId === id)[0];

    const apps = describe({});
    assert.deepStrictEqual(apps.map(app => app.packageId).sort(), ['Market0001', 'Twice00001', 'Unknown001', 'io.github.owner.app', 'xvvl3S1bvH'].sort());
    assert.strictEqual(find(apps, 'Market0001').name, 'Old - name');
    assert.deepStrictEqual(find(apps, 'Market0001').update, { marketFile: 'Market.wgt', version: '1.2.0' });
    assert.deepStrictEqual(find(apps, 'xvvl3S1bvH').update, { repo: 'reisxd/TizenBrew', version: '2.0.5' });
    // Two files have this ID, so nobody knows which one would be the update.
    assert.strictEqual(find(apps, 'Twice00001').update, null);
    assert.strictEqual(find(apps, 'io.github.owner.app').update, null);

    // The number inside a package is often not the one of its release: after installing it, there is no update.
    const records = {
        xvvl3S1bvH: { repo: 'reisxd/TizenBrew', tag: 'v2.0.5', version: '2.0.4' },
        Market0001: { marketFile: 'Market.wgt', sha256: 'sha-Market.wgt', version: '1.0.0' },
        Twice00001: { marketFile: 'B.wgt', sha256: 'old', version: '1.0' }
    };
    const recorded = describe(records);
    assert.strictEqual(find(recorded, 'xvvl3S1bvH').update, null);
    assert.strictEqual(find(recorded, 'Market0001').update, null);
    assert.deepStrictEqual(find(recorded, 'Twice00001').update, { marketFile: 'B.wgt', version: '8' });
    // Installed from a file of this computer: the marketplace still tells when there is a newer one.
    const fromFile = records => find(describe(records), 'Market0001').update;
    assert.deepStrictEqual(fromFile({ Market0001: { sha256: 'other', version: '1.0.0' } }), { marketFile: 'Market.wgt', version: '1.2.0' });
    assert.strictEqual(fromFile({ Market0001: { sha256: 'sha-Market.wgt', version: '1.0.0' } }), null);
    const twice = sha256 => find(describe({ Twice00001: { sha256, version: '1.0' } }), 'Twice00001');
    assert.deepStrictEqual([twice('other').update, twice('sha-A.wgt').update], [null, null]);
    assert.deepStrictEqual(find(describe({ xvvl3S1bvH: { sha256: 'any', version: '2.0.4' } }), 'xvvl3S1bvH').update, { repo: 'reisxd/TizenBrew', version: '2.0.5' });
    // The files that a saved list of apps names, to install them again.
    assert.deepStrictEqual(['Market0001', 'Twice00001', 'xvvl3S1bvH', 'Unknown001'].map(id => find(recorded, id).marketFile), ['Market.wgt', 'B.wgt', null, null]);
    // Without a list from the TV only the own records are left.
    assert.deepStrictEqual(describeApps(null, records, [], {}).map(app => app.packageId).sort(), Object.keys(records).sort());
});

test('tells an empty list from no list', () => {
    assert.deepStrictEqual(parseAppList('get app list...\napps count: 0\n'), []);
    assert.strictEqual(parseAppList('/bin/sh: vd_applist: not found'), null);
    assert.strictEqual(parseAppList(''), null);
    assert.strictEqual(compareVersions('v1.10', '1.9.9'), 1);
    assert.strictEqual(compareVersions('nightly', '1'), 0);
});

function openQueue(options) {
    const started = [];
    const status = Object.assign({ busy: false, connected: true }, options);
    const queue = createInstallQueue({
        isBusy: () => status.busy,
        isConnected: () => status.connected,
        start: file => { status.busy = true; started.push(file); },
        onUpdate: () => { }
    });
    const finish = (result, marketFile) => {
        status.busy = false;
        queue.jobFinished({ kind: 'install', marketFile: marketFile || started[started.length - 1], result });
    };
    return { queue, started, status, finish, states: () => queue.getState().items.map(item => item.state).join() };
}
const files = names => names.map(file => ({ file, label: file }));
const failure = code => ({ ok: false, error: { code } });

test('the queue goes on after a refused app', () => {
    const { queue, started, finish, states } = openQueue();
    queue.add(files(['a', 'b', 'c']));
    queue.add(files(['b', 'd']));
    assert.strictEqual(states(), 'running,waiting,waiting,waiting');
    finish({ ok: true });
    finish(failure('AUTHOR_CERT_MISMATCH'));
    queue.remove(4);
    finish({ ok: true });
    assert.deepStrictEqual(started, ['a', 'b', 'c']);
    assert.strictEqual(states(), 'done,failed,done');
    assert.deepStrictEqual(queue.getState().items[1].error, { code: 'AUTHOR_CERT_MISMATCH' });
    queue.add(files(['b']));
    assert.strictEqual(states(), 'done,running,done');
    finish({ ok: true });
    queue.add(files(['z']));
    assert.strictEqual(states(), 'running');
});

test('the queue waits for the user when every app would fail', () => {
    const { queue, started, status, finish, states } = openQueue();
    queue.add(files(['a', 'b', 'c']));
    finish(undefined);
    assert.strictEqual(queue.getState().paused, 'sign-in');
    assert.strictEqual(states(), 'waiting,waiting,waiting');
    // The user signed in, and the interrupted install was repeated on its own.
    status.busy = true;
    finish({ ok: true }, 'a');
    assert.strictEqual(states(), 'done,running,waiting');
    status.connected = false;
    finish(failure('TV_CONNECTION_LOST'));
    assert.strictEqual(queue.getState().paused, 'connection');
    status.connected = true;
    queue.resume();
    assert.strictEqual(states(), 'done,failed,running');
    finish({ ok: true });
    assert.deepStrictEqual(started, ['a', 'b', 'c']);
    assert.strictEqual(queue.getState().paused, null);
});

test('the queue waits for an install that was started elsewhere', () => {
    const { queue, started, finish, status } = openQueue({ busy: true });
    queue.add(files(['a', null, 'b'].filter(Boolean)));
    assert.deepStrictEqual(started, []);
    finish({ ok: true }, 'other');
    assert.deepStrictEqual(started, ['a']);
    assert.strictEqual(status.busy, true);
    queue.remove();
    assert.strictEqual(queue.getState().items.length, 1);
});

test('an install that is already running joins the queue', () => {
    let current = { file: 'a', label: 'A' };
    const queue = createInstallQueue({ isBusy: () => Boolean(current), isConnected: () => true, current: () => current, start: file => { current = { file, label: file }; }, onUpdate: () => { } });
    queue.add(files(['b', 'a']));
    assert.deepStrictEqual(queue.getState().items.map(item => [item.label, item.state]), [['A', 'running'], ['b', 'waiting']]);
    current = null;
    queue.jobFinished({ kind: 'install', marketFile: 'a', result: { ok: true } });
    assert.deepStrictEqual(queue.getState().items.map(item => item.state), ['done', 'running']);
});

test('keeps the chosen files only while the queue needs them', () => {
    const uploads = createUploads({ maxTotal: 10 });
    const add = (id, size, owner) => uploads.add(id, { buffer: Buffer.alloc(size), label: id }, owner);
    assert.deepStrictEqual([add('upload:a', 4, 1), add('upload:a', 1, 1), add('b.wgt', 1, 1), add('upload:../c', 1, 1), add('upload:d', 0, 1), add('upload:e', 7, 1), add('upload:f', 6, 1)],
        [true, false, false, false, false, false, true]);
    // An update of the queue between the upload and the request to install it changes nothing.
    uploads.follow([{ file: 'Market.wgt', state: 'running' }]);
    assert.strictEqual(uploads.count(), 2);
    uploads.follow([{ file: 'upload:a', state: 'failed' }]);
    uploads.forgetOwner(1);
    assert.strictEqual(uploads.count(), 1);
    assert.strictEqual(uploads.get('upload:a').label, 'upload:a');
    uploads.follow([{ file: 'upload:a', state: 'done' }]);
    assert.strictEqual(uploads.count(), 0);
});

test('the final check names the missing step', () => {
    const tv = (developerMode, developerIP) => ({ developerMode, developerIP });
    assert.strictEqual(describeSetup(tv('1', '192.168.1.20'), true), 'host-pc');
    assert.strictEqual(describeSetup(tv('1', '127.0.0.1'), true), 'restart');
    assert.strictEqual(describeSetup(tv('1', '127.0.0.1'), false), 'done');
    assert.strictEqual(describeSetup(tv('1', '1.0.0.127'), false), 'done');
    assert.strictEqual(describeSetup(tv('0', '127.0.0.1'), false), 'developer-off');
    assert.strictEqual(describeSetup({}, false), 'unknown');
    assert.strictEqual(describeSetup(null, false), 'offline');
});

test('reports a newer release and only links to the own repository', async () => {
    let requests = 0;
    let time = 1e12;
    let answer = { ok: true, status: 200, json: async () => ({ tag_name: 'v2.1.0', html_url: 'https://evil.example/' }) };
    const check = createUpdateCheck({ repo: 'me/app', version: '2.0.0', now: () => time, log: () => { }, request: async () => { requests++; if (!answer) throw new Error('offline'); return answer; } });
    assert.deepStrictEqual((await check.check()).update, { version: '2.1.0', url: 'https://github.com/me/app/releases/tag/v2.1.0', notes: '' });
    await check.check(true);
    assert.strictEqual(requests, 1);
    time += 7 * 3600 * 1000;
    for (const [tag, expected] of [['v2.0.0', null], ['v1.1.3', null], ['../../x', null], [undefined, null]]) {
        answer = { ok: true, status: 200, json: async () => ({ tag_name: tag }) };
        assert.strictEqual((await check.check()).update, expected, String(tag));
        time += 7 * 3600 * 1000;
    }
    answer = { ok: false, status: 404 };
    assert.deepStrictEqual([(await check.check()).failed, (await check.check()).update], [false, null]);
    time += 7 * 3600 * 1000;
    answer = null;
    assert.strictEqual((await check.check()).failed, true);
});

test('the diagnostics do not contain private data', () => {
    const text = hidePrivateData([
        'at C:\\Users\\Mario Rossi\\x.js', 'at C:/Users/Mario Rossi/y.js', 'user "mario rossi" on DESK-42', 'mail a.b@example.com', 'from 203.0.113.9 to 192.168.1.25 and 127.0.0.1',
        'mac aa:bb:cc:dd:ee:ff', 'uuid:12345678-1234-1234-1234-123456789abc', 'fe80::1ff:fe23:4567:890a', 'access_token=abc', '2026-12-28T10:20:30.123Z [INFO] ok'
    ].join('\n'), { home: 'C:\\Users\\Mario Rossi', name: 'Mario Rossi', host: 'DESK-42' });
    assert.ok(!/mario|rossi|desk-42|example\.com|93\.40|aa:bb|123456789abc|fe80|token=abc/i.test(text), text);
    ['~\\x.js', '~/y.js', '192.168.1.25', '127.0.0.1', '2026-12-28T10:20:30.123Z [INFO] ok'].forEach(part => assert.ok(text.includes(part), part));
});

test('does not wait longer than allowed for a slow answer', async () => {
    const { within } = require('../utils/TvApps.js');
    const later = (value, milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds, value));
    assert.strictEqual(await within(later('fast', 1), 2000, 'Too slow.'), 'fast');
    await assert.rejects(within(later('slow', 500), 20, 'Too slow.'), /Too slow/);
    await assert.rejects(within(Promise.reject(new Error('broken')), 2000, 'Too slow.'), /broken/);
});
