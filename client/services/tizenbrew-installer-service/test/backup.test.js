"use strict";

const test = require('node:test');
const assert = require('node:assert');
const { createBackup, openBackup, readExpiry } = require('../utils/CertificateBackup.js');
const { createConfig } = require('./serviceHarness.js');

const PASSWORD = 'correct horse è';

test('a backup can only be opened with its password', async () => {
    const config = Object.assign(createConfig(), { authorReused: true });
    const text = await createBackup(config, PASSWORD);
    [config.authorCert.slice(0, 60), config.distributorCert.slice(0, 60), config.password, PASSWORD].forEach(secret => assert.ok(!text.includes(secret)));
    assert.deepStrictEqual(await openBackup(text, PASSWORD), Object.assign({ authorRejected: false }, config));
    // The same letters in their other Unicode form.
    assert.strictEqual((await openBackup(`\uFEFF${text}`, PASSWORD.normalize('NFD'))).password, config.password);
    await assert.rejects(openBackup(text, 'something else'), { backupCode: 'PASSWORD_WRONG' });
    await assert.rejects(openBackup(text, undefined), { backupCode: 'PASSWORD_WRONG' });
    assert.notStrictEqual(await createBackup(config, PASSWORD), text);
    assert.ok(new Date(readExpiry(config)) > new Date());
    assert.strictEqual(readExpiry({ authorCert: 'x', distributorCert: 'y', password: 'z' }), null);
});

test('refuses weak passwords, missing certificates and other files', async () => {
    const config = createConfig();
    await assert.rejects(createBackup(config, 'short'), { backupCode: 'PASSWORD_SHORT' });
    await assert.rejects(createBackup({ authorCert: null, distributorCert: null, password: null }, PASSWORD), { backupCode: 'NO_CERTIFICATE' });
    const backup = JSON.parse(await createBackup(config, PASSWORD));
    const change = changes => JSON.stringify(Object.assign({}, backup, changes));
    for (const text of ['', '{}', 'null', null, JSON.stringify(config), change({ data: 5 }), change({ kdf: null }), change({ kdf: Object.assign({}, backup.kdf, { iterations: 1e12 }) })]) {
        await assert.rejects(openBackup(text, PASSWORD), { backupCode: 'FILE_INVALID' }, String(text).slice(0, 60));
    }
    await assert.rejects(openBackup(change({ version: 2 }), PASSWORD), { backupCode: 'FILE_TOO_NEW' });
    await assert.rejects(openBackup(change({ data: `AAAA${backup.data.slice(4)}` }), PASSWORD), { backupCode: 'PASSWORD_WRONG' });
    // Encrypted correctly, but the certificates inside are not usable.
    const broken = await createBackup({ authorCert: 'QUJD', distributorCert: 'QUJD', password: 'x' }, PASSWORD);
    await assert.rejects(openBackup(broken, PASSWORD), { backupCode: 'FILE_INVALID' });
});
