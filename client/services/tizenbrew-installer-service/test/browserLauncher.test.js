"use strict";

const test = require('node:test');
const assert = require('node:assert');
const childProcess = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { shouldOpenBrowser, openBrowser } = require('../utils/BrowserLauncher.js');

test('only the packaged app on macOS and Linux opens the page itself', () => {
    assert.deepStrictEqual(['darwin', 'linux', 'win32'].map(platform => shouldOpenBrowser(platform, true, {})), [true, true, false]);
    assert.strictEqual(shouldOpenBrowser('linux', false, {}), false);
    assert.strictEqual(shouldOpenBrowser('linux', true, { TBI_OPEN_BROWSER: '0' }), false);
});

test('tells whether a browser was opened', async () => {
    const calls = [];
    const spawn = (event, value) => (command, args) => {
        calls.push([command, args]);
        const child = Object.assign(new EventEmitter(), { unref: () => { } });
        setImmediate(() => child.emit(event, value));
        return child;
    };
    assert.strictEqual(await openBrowser('http://a', { platform: 'darwin', spawn: spawn('exit', 0) }), true);
    assert.strictEqual(await openBrowser('http://a', { platform: 'linux', spawn: spawn('exit', 3) }), false);
    assert.strictEqual(await openBrowser('http://a', { platform: 'linux', spawn: spawn('error', new Error('ENOENT')) }), false);
    assert.deepStrictEqual(calls.map(call => call[0]), ['open', 'xdg-open', 'xdg-open']);
    assert.strictEqual(await openBrowser('http://a', { platform: 'win32', spawn: () => assert.fail() }), false);
});

// Runs the service as if it was the packaged app on Linux. Instead of a browser, a line is printed.
function startPackaged(t, env) {
    const stub = `Object.defineProperty(process, 'platform', { value: 'linux' }); process.pkg = {};
        require('child_process').spawn = (command, args) => { console.log('OPENED ' + args[0]);
            const child = new (require('events').EventEmitter)(); child.unref = () => { }; setImmediate(() => child.emit('exit', 0)); return child; };`;
    const code = `${stub} require(${JSON.stringify(path.join(__dirname, '..', 'index.js'))});`;
    const child = childProcess.spawn(process.execPath, ['-e', code], { env: Object.assign({}, process.env, env) });
    const app = { output: '', child, ended: new Promise(resolve => child.on('exit', resolve)) };
    [child.stdout, child.stderr].forEach(stream => stream.on('data', data => { app.output += data; }));
    t.after(() => child.kill());
    return app;
}

test('starting the app twice shows the page of the first one again', async t => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-twice-'));
    t.after(() => fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
    const env = { HOME: home, USERPROFILE: home, TBI_PORT: '18191', TBI_AUTH_PORT: '18192' };
    const waitFor = async (app, text) => { for (let i = 0; i < 100 && !app.output.includes(text); i++) await new Promise(resolve => setTimeout(resolve, 100)); assert.ok(app.output.includes(text), app.output); };

    const first = startPackaged(t, env);
    await waitFor(first, 'It is now open in your browser: http://127.0.0.1:18191/');
    const second = startPackaged(t, env);
    assert.strictEqual(await second.ended, 0, second.output);
    assert.ok(second.output.includes('OPENED http://127.0.0.1:18191/ui/dist/index.html/desktop'));
    assert.strictEqual(first.child.exitCode, null);

    const other = http.createServer((_, response) => response.end('something else'));
    await new Promise(resolve => other.listen(18193, '127.0.0.1', resolve));
    t.after(() => other.close());
    const third = startPackaged(t, Object.assign({}, env, { TBI_PORT: '18193', TBI_AUTH_PORT: '18194' }));
    assert.strictEqual(await third.ended, 1);
    assert.ok(third.output.includes('Another program is using port 18193'), third.output);
});

test('another version that is still running is not shown instead of this one', async t => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-old-'));
    t.after(() => fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
    // Up to version 2.1.0 there is no page with the version.
    let info = null;
    const old = http.createServer((request, response) => {
        if (request.url.endsWith('/health')) return response.end('tizenbrew-reimagined-service-v5');
        response.statusCode = info ? 200 : 404;
        response.end(info || 'Cannot GET');
    });
    await new Promise(resolve => old.listen(18195, '127.0.0.1', resolve));
    t.after(() => old.close());
    const env = { HOME: home, USERPROFILE: home, TBI_PORT: '18195', TBI_AUTH_PORT: '18196' };
    for (const text of ['An older version of TizenBrew Reimagined is still running', 'Version 1.2.3 of TizenBrew Reimagined is still running']) {
        const app = startPackaged(t, env);
        assert.strictEqual(await app.ended, 1, app.output);
        assert.ok(app.output.includes(text), app.output);
        assert.ok(!app.output.includes('OPENED'), app.output);
        info = '1.2.3\n\nidle';
    }
});
