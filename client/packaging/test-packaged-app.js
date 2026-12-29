"use strict";

// Starts a packaged service on its own ports, with an empty home folder, and checks that it serves the page.
// Usage: node test-packaged-app.js <file>
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const file = path.resolve(process.argv[2] || '');
const port = 18091;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-packaged-'));

const get = address => new Promise((resolve, reject) => {
    const req = http.get(`http://127.0.0.1:${port}${address}`, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.setTimeout(5000, () => req.destroy(new Error('No answer.')));
    req.on('error', reject);
});
const expect = (isTrue, message) => { if (!isTrue) throw new Error(message); };

async function check() {
    let health = null;
    for (let i = 0; i < 60 && !health; i++) {
        await new Promise(resolve => setTimeout(resolve, 500));
        expect(app.exitCode === null, `The app stopped with code ${app.exitCode}.`);
        health = await get('/__tizenbrew_reimagined/health').catch(() => null);
    }
    expect(health && health.text.startsWith('tizenbrew-reimagined-service'), 'The app did not answer.');
    const page = await get('/ui/dist/index.html/desktop');
    const script = /<script[^>]+src="(\/ui\/[^"]+\.js)"/.exec(page.text);
    expect(page.status === 200 && script, 'The page is missing.');
    const source = await get(new URL(script[1], `http://127.0.0.1:${port}/ui/dist/index.html/desktop`).pathname);
    expect(source.status === 200 && source.text.length > 10000 && !source.text.startsWith('<'), 'The script of the page is missing.');
    console.log(`OK: ${path.basename(file)} starts and serves its page.`);
}

const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home, TBI_PORT: String(port), TBI_AUTH_PORT: '14794', TBI_OPEN_BROWSER: '0', TBI_UPDATE_CHECK: '0' });
const app = spawn(file, [], { env, stdio: ['ignore', 'inherit', 'inherit'] });
app.on('error', error => { console.error(error.message); process.exit(1); });
check().then(() => 0, error => { console.error(`FAILED: ${error.message}`); return 1; }).then(code => {
    app.once('exit', () => {
        fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
        process.exit(code);
    });
    app.kill();
});
