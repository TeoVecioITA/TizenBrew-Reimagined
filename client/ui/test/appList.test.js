import assert from 'node:assert';
import test from 'node:test';
import { isOnTv, readList, readRepo, resolveApps, writeList } from '../src/components/market/appList.js';
import { isRecent, prepareCatalog } from '../src/components/market/catalog.js';

const variant = (file, packageId, more) => ({ file, label: file, packageId, installable: true, flags: [], ...more });
const catalog = prepareCatalog({
    categories: [{ id: 'games', name: 'Games', color: '#112233' }],
    apps: [
        { id: 'One', name: 'One', category: 'games', added: '2026-12-20', icon: 'https://example.com/one.png', variants: [variant('One.wgt', 'OneApp0001')] },
        { id: 'Two', name: 'Two', added: '2026-01-01', variants: [variant('Two-a.wgt', 'TwoApp0001', { installable: false }), variant('Two-b.wgt', 'TwoApp0001', { flags: ['root'] })] }
    ]
});

test('a list survives writing and reading', () => {
    const { file, apps } = writeList(' My TV: living room ', [
        { name: 'One', marketFile: 'One.wgt', packageId: 'OneApp0001' }, { name: 'Brew', repo: 'reisxd/TizenBrew' }, { name: 'Brew again', repo: 'ReisXD/tizenbrew' }, { name: 'Mine', packageId: 'MyOwn00001' }
    ]);
    assert.strictEqual(file.name, 'My-TV-living-room.tbapps');
    assert.strictEqual(apps.length, 3);
    assert.deepStrictEqual(readList(`\uFEFF${file.content}`), { name: 'My TV: living room', apps });
    assert.strictEqual(writeList('Il più bello 🎮', []).file.name, 'Il-più-bello.tbapps');
    assert.strictEqual(writeList('../..', []).file.name, 'apps.tbapps');
});

test('a list of someone else cannot bring anything unexpected', () => {
    const list = apps => JSON.stringify({ type: 'tizenbrew-apps', version: 1, name: 'x', apps });
    ['', 'null', '[]', '{"type":"other","version":1}', '{"type":"tizenbrew-apps","version":"1"}', list([]), list('x'), list([null, 3, {}])]
        .forEach(text => assert.deepStrictEqual(readList(text), { error: 'FILE_INVALID' }, text));
    assert.strictEqual(readList('{"type":"tizenbrew-apps","version":2}').error, 'FILE_TOO_NEW');
    const { apps } = readList(list([
        { name: 'a\u202eb\n', marketFile: '../../etc/passwd' }, { name: 'c', repo: 'https://evil.example/x' }, { name: 'd', repo: 'a/b/c' }, { name: 'e', url: 'https://evil.example', repo: 'me/app' }
    ]));
    assert.deepStrictEqual(apps, [{ name: 'a b' }, { name: 'c' }, { name: 'd' }, { name: 'e', repo: 'me/app' }]);
    assert.strictEqual(readList(list(Array.from({ length: 80 }, (_, index) => ({ name: `app ${index}` })))).apps.length, 50);
});

test('apps are found again after their file got another name', () => {
    const found = resolveApps([
        { name: 'Fake name', marketFile: 'One.wgt' }, { name: 'Old', marketFile: 'Two-old.wgt', packageId: 'TwoApp0001' }, { name: 'Gone', marketFile: 'Gone.wgt' },
        { name: 'Brew', repo: 'reisxd/TizenBrew' }, { name: 'Mine', packageId: 'MyOwn00001' }
    ], catalog);
    assert.deepStrictEqual(found.map(app => [app.name, app.state, app.marketFile]), [
        ['One', 'market', 'One.wgt'], ['Two (Two-b.wgt)', 'market', 'Two-b.wgt'], ['Gone', 'missing', 'Gone.wgt'], ['Brew', 'github', undefined], ['Mine', 'file', undefined]
    ]);
    assert.strictEqual(found[1].isRoot, true);
    const installed = [{ packageId: 'OneApp0001' }, { packageId: 'x', repo: 'ReisXD/TizenBrew' }];
    assert.deepStrictEqual(found.map(app => isOnTv(app, installed)), [true, false, false, true, false]);
});

test('reads a repository from what people paste', () => {
    ['reisxd/TizenBrew', ' https://github.com/reisxd/TizenBrew ', 'github.com/reisxd/TizenBrew/releases/latest', 'https://github.com/reisxd/TizenBrew.git', 'https://www.github.com/reisxd/TizenBrew?tab=readme#x']
        .forEach(text => assert.strictEqual(readRepo(text), 'reisxd/TizenBrew', text));
    ['', 'reisxd', 'https://example.com/a/b', 'a b/c', null].forEach(text => assert.strictEqual(readRepo(text), null, String(text)));
});

test('new apps are those of the last two weeks', () => {
    const now = Date.parse('2026-12-29T12:00:00Z');
    assert.deepStrictEqual(catalog.apps.map(app => isRecent(app, now)), [true, false]);
    assert.strictEqual(isRecent({ added: '' }, now), false);
});
