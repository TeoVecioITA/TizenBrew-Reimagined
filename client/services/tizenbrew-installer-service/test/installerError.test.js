"use strict";

const test = require('node:test');
const assert = require('node:assert');
const forge = require('node-forge');
const {
    createInstallerError, toPayload, toLogLine, isValidPackageId, classifyInstallOutput, classifyUninstallOutput,
    classifyConnectionError, classifyDownloadError, classifyGitHubStatus
} = require('../utils/InstallerError.js');
const { isAllowedOrigin } = require('../utils/OriginPolicy.js');
const { createSamsungCertificate, findReusableAuthor } = require('../utils/SamsungCertificateCreation.js');

const wrap = result => `install xvvl3S1bvH package_path /home/owner/share/tmp/sdk_tools/package.wgt\napp_id[xvvl3S1bvH] install start\napp_id[xvvl3S1bvH] installing[10]\n${result}\nspend time for wascmd is [2122]ms`;
const installCode = output => {
    const error = classifyInstallOutput(output, { packageId: 'xvvl3S1bvH' });
    return error && error.installerCode;
};
const uninstallCode = output => {
    const error = classifyUninstallOutput(output);
    return error && error.installerCode;
};
const systemError = code => Object.assign(new Error(`connect ${code} 192.0.2.1:26101`), { code });

test('recognises the reported author certificate failure', () => {
    const output = 'install xvvl3S1bvH package_path /home/owner/share/tmp/sdk_tools/package.wgt app_id[xvvl3S1bvH] install start app_id[xvvl3S1bvH] installing[10] app_id[xvvl3S1bvH] installing[20] app_id[xvvl3S1bvH] install failed[118, -11], reason: Author certificate not match : spend time for wascmd is [2122]ms';
    const payload = toPayload(classifyInstallOutput(output, { packageId: 'xvvl3S1bvH' }));
    assert.deepStrictEqual(payload, { code: 'AUTHOR_CERT_MISMATCH', detail: output, context: { packageId: 'xvvl3S1bvH' } });
});

test('classifies install output', () => {
    const cases = [
        [wrap('app_id[xvvl3S1bvH] install failed[118, -11], reason: '), 'AUTHOR_CERT_MISMATCH'],
        [wrap('app_id[xvvl3S1bvH] install failed[118, -12], reason: Check certificate error : :Invalid certificate chain with certificate in signature.:<-3>'), 'CERTIFICATE_INVALID'],
        [wrap('app_id[xvvl3S1bvH] install failed[118012], reason: Signature verification failed'), 'CERTIFICATE_INVALID'],
        [wrap('app_id[xvvl3S1bvH] install failed[116], reason: Not enough space'), 'TV_STORAGE_FULL'],
        [wrap('app_id[xvvl3S1bvH] install failed[118], reason: Unsupported API version'), 'TV_VERSION_UNSUPPORTED'],
        [wrap('app_id[xvvl3S1bvH] install failed[118, -4], reason: Operation not allowed'), 'INSTALL_FAILED'],
        ['/bin/sh: vd_appinstall: not found', 'INSTALL_FAILED'],
        ['', 'INSTALL_NO_RESPONSE'],
        [' \n', 'INSTALL_NO_RESPONSE'],
        [wrap('app_id[xvvl3S1bvH] install completed'), null],
        ['OK, all done', null]
    ];
    cases.forEach(([output, expected]) => assert.strictEqual(installCode(output), expected, output));
});

test('classifies uninstall output, treating unclear results as no failure', () => {
    const cases = [
        ['app_id[xvvl3S1bvH] uninstall completed\nspend time for wascmd is [640]ms', null],
        ['', null],
        ['something new', null],
        ['app xvvl3S1bvH is not installed, error', null],
        ['app_id[xvvl3S1bvH] uninstall failed[132]', 'UNINSTALL_FAILED'],
        ['/bin/sh: vd_appuninstall: not found', 'UNINSTALL_FAILED']
    ];
    cases.forEach(([output, expected]) => assert.strictEqual(uninstallCode(output), expected, output));
});

test('classifies connection errors', () => {
    const cases = { ECONNREFUSED: 'TV_REFUSED', ECONNRESET: 'TV_RESET', ETIMEDOUT: 'TV_TIMEOUT', EHOSTUNREACH: 'TV_TIMEOUT', ENETUNREACH: 'TV_TIMEOUT', ENOTFOUND: 'IP_INVALID', EOTHER: 'UNKNOWN' };
    Object.keys(cases).forEach(code => assert.strictEqual(classifyConnectionError(systemError(code)).installerCode, cases[code], code));
});

test('classifies download and GitHub errors', () => {
    assert.strictEqual(classifyDownloadError(systemError('ENOTFOUND')).installerCode, 'NETWORK_OFFLINE');
    assert.strictEqual(classifyDownloadError(new Error('Request timed out after 60000 ms.')).installerCode, 'DOWNLOAD_FAILED');
    assert.deepStrictEqual(toPayload(classifyGitHubStatus(404, 'Not Found', 'a/b')), { code: 'GITHUB_NOT_FOUND', detail: 'GitHub API error: HTTP 404 Not Found', context: { repo: 'a/b', httpStatus: 404 } });
    assert.strictEqual(classifyGitHubStatus(403).installerCode, 'GITHUB_RATE_LIMIT');
    assert.strictEqual(classifyGitHubStatus(429).installerCode, 'GITHUB_RATE_LIMIT');
    assert.strictEqual(classifyGitHubStatus(500).installerCode, 'DOWNLOAD_FAILED');
});

test('only accepts package IDs that are safe in a shell command', () => {
    ['xvvl3S1bvH', 'org.tizen.app-1'].forEach(id => assert.ok(isValidPackageId(id), id));
    ['', 'a b', 'x;reboot', '$(id)', '-rf', 'a\nb', 'a\n', null, {}, 'x'.repeat(200)].forEach(id => assert.ok(!isValidPackageId(id), String(id)));
});

test('keeps tokens out of the log line', () => {
    const line = toLogLine(createInstallerError('CERTIFICATE_CREATE_FAILED', `bad request\n{"access_token":"s3cr3t","user_id": "me42"} ${'A'.repeat(60)}`));
    assert.match(line, /^\[CERTIFICATE_CREATE_FAILED\] bad request/);
    assert.doesNotMatch(line, /s3cr3t|me42|AAAA|\n/);
    assert.doesNotMatch(toLogLine(createInstallerError('UNKNOWN', `key ${'ab1/'.repeat(20)}`)), /ab1/);
    assert.match(toLogLine(createInstallerError('UNKNOWN', '/home/owner/share/tizenbrewInstallerConfig')), /tizenbrewInstallerConfig/);
});

test('checks WebSocket origins', () => {
    [undefined, 'http://localhost:5173', 'https://127.0.0.1', 'http://[::1]:8091', 'http://192.0.2.5:8091'].forEach(origin => {
        assert.ok(isAllowedOrigin(origin, '192.0.2.5:8091', false), String(origin));
    });
    // The packaged app on the TV has no web origin; on a computer these are sandboxed iframes, files and extensions.
    ['null', 'file://', 'app://tizenbrew'].forEach(origin => {
        assert.ok(isAllowedOrigin(origin, '192.0.2.5:8091', true), origin);
        assert.ok(!isAllowedOrigin(origin, '192.0.2.5:8091', false), origin);
    });
    ['https://example.com', 'http://localhost.example.com', 'http://127.0.0.1.example.com', 'http://192.0.2.5:9000'].forEach(origin => {
        assert.ok(!isAllowedOrigin(origin, '192.0.2.5:8091', false), origin);
        assert.ok(!isAllowedOrigin(origin, '192.0.2.5:8091', true), origin);
    });
    assert.ok(!isAllowedOrigin('http://evil.example:8091', 'evil.example:8091', false));
});

test('certificate creation rejects when the TV cannot be asked for its DUID', () => {
    return assert.rejects(createSamsungCertificate({}, {}, { _stream: { destroyed: true } }, false), error => error.installerCode === 'CERTIFICATE_CREATE_FAILED');
});

test('only a working and unexpired author certificate is reused', () => {
    const createConfig = (years, password) => {
        const keys = forge.pki.rsa.generateKeyPair(2048);
        const certificate = forge.pki.createCertificate();
        certificate.publicKey = keys.publicKey;
        certificate.validity.notBefore.setFullYear(certificate.validity.notBefore.getFullYear() - 2);
        certificate.validity.notAfter.setFullYear(certificate.validity.notAfter.getFullYear() + years);
        certificate.sign(keys.privateKey, forge.md.sha512.create());
        const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [certificate], password);
        return { authorCert: forge.util.encode64(forge.asn1.toDer(p12).getBytes()), password };
    };
    const valid = createConfig(1, 'right');
    assert.strictEqual(findReusableAuthor(valid).password, 'right');
    assert.strictEqual(findReusableAuthor(Object.assign({}, valid, { password: 'wrong' })), null);
    assert.strictEqual(findReusableAuthor(Object.assign({}, valid, { authorRejected: true })), null);
    assert.strictEqual(findReusableAuthor(createConfig(-1, 'right')), null);
    assert.strictEqual(findReusableAuthor({ authorCert: 'bm90IGEgcDEy', password: 'x' }), null);
    assert.strictEqual(findReusableAuthor({ authorCert: null, password: null }), null);
});
