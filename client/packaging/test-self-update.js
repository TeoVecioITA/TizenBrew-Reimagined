"use strict";

// Lets a packaged app for macOS or Linux replace itself with a "new version": a script that only leaves a mark.
// The release comes from a server on this computer. Usage: node test-self-update.js <file>
const { execFileSync, spawn } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const WebSocket = require('../services/tizenbrew-installer-service/node_modules/ws-new');

const PORT = 18093;
const APP_INFO = 20;
const REPO = 'TeoVecioITA/TizenBrew-Reimagined';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-self-update-'));
const name = `TizenBrew-Reimagined_${process.platform === 'darwin' ? 'MacOS' : 'Linux'}_${process.arch}`;
const program = path.join(home, 'my app');
const mark = path.join(home, 'mark');

function createRelease() {
    const folder = path.join(home, 'release');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, name), `#!/bin/sh\nif [ "$TBI_PRINT_VERSION" = 1 ]; then echo 99.0.0; exit 0; fi\necho "$TBI_RESTARTED" > '${mark}'\nexit 7\n`, { mode: 0o755 });
    const isMac = process.platform === 'darwin';
    const file = path.join(home, `${name}${isMac ? '.zip' : '.tar.gz'}`);
    if (isMac) execFileSync('zip', ['-q', file, name], { cwd: folder });
    else execFileSync('tar', ['-czf', file, '-C', folder, name]);
    return { file: path.basename(file), content: fs.readFileSync(file) };
}

function serve({ file, content }) {
    const server = http.createServer((req, res) => {
        if (!req.url.endsWith('/releases/latest')) return res.end(content);
        res.end(JSON.stringify({ tag_name: 'v99.0.0', assets: [{
            name: file, size: content.length, digest: `sha256:${createHash('sha256').update(content).digest('hex')}`,
            browser_download_url: `http://127.0.0.1:${server.address().port}/${REPO}/releases/download/v99.0.0/${file}`
        }] }));
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function connect() {
    return new Promise(resolve => {
        const socket = new WebSocket(`ws://127.0.0.1:${PORT}`, { origin: `http://127.0.0.1:${PORT}` });
        socket.on('error', () => resolve(null));
        socket.on('open', () => resolve(socket));
    });
}

async function check() {
    fs.copyFileSync(path.resolve(process.argv[2] || ''), program);
    fs.chmodSync(program, 0o755);
    const releasePort = await serve(createRelease());
    const app = spawn(program, [], { stdio: ['ignore', 'inherit', 'inherit'], env: Object.assign({}, process.env, {
        HOME: home, TBI_PORT: String(PORT), TBI_AUTH_PORT: '14796', TBI_OPEN_BROWSER: '0', TBI_UPDATE_API: `http://127.0.0.1:${releasePort}`
    }) });
    const ended = new Promise(resolve => app.on('exit', resolve));
    const timer = setTimeout(() => app.kill('SIGKILL'), 90000);
    let socket = null;
    while (!socket && app.exitCode === null) {
        await new Promise(resolve => setTimeout(resolve, 500));
        socket = await connect();
    }
    if (!socket) throw new Error('The app did not answer.');
    let isStarted = false;
    socket.on('error', () => { });
    socket.on('message', data => {
        const { type, payload } = JSON.parse(data);
        if (type !== APP_INFO) return;
        console.log(`Update: ${payload.install.phase}`);
        if (payload.install.phase === 'failed') app.kill('SIGKILL');
        if (!payload.canInstall || isStarted) return;
        isStarted = true;
        socket.send(JSON.stringify({ type: APP_INFO, payload: { action: 'install' } }));
    });
    socket.send(JSON.stringify({ type: APP_INFO, payload: {} }));
    const code = await ended;
    clearTimeout(timer);
    // The old process ends together with the new version, and with its result.
    if (code !== 7 || fs.readFileSync(mark, 'utf8').trim() !== '1') throw new Error(`The new version did not start (${code}).`);
    if (!fs.readFileSync(program, 'utf8').startsWith('#!/bin/sh')) throw new Error('The file was not replaced.');
    console.log('OK: the app replaces itself and starts the new version.');
}

check().then(() => 0, error => { console.error(`FAILED: ${error.message}`); return 1; }).then(code => {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    process.exit(code);
});
