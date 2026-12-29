// Drives an installed Chrome, Chromium or Edge without a window, with an empty profile and without extra packages.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const candidates = [
    process.env.TBI_BROWSER,
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function openBrowser() {
    const program = candidates.find(file => fs.existsSync(file));
    if (!program) throw new Error('No Chrome, Chromium or Edge was found. Set TBI_BROWSER to the path of one.');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-page-'));
    const child = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--lang=en-US', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const port = await new Promise((resolve, reject) => {
        let output = '';
        const timer = setTimeout(() => reject(new Error(`The browser did not start: ${output}`)), 30000);
        child.stderr.on('data', data => {
            output += data;
            const found = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(output);
            if (!found) return;
            clearTimeout(timer);
            resolve(found[1]);
        });
    });
    let target;
    while (!target) {
        const pages = await fetch(`http://127.0.0.1:${port}/json`).then(response => response.json(), () => []);
        target = pages.find(page => page.type === 'page');
        if (!target) await wait(100);
    }
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const waiting = new Map();
    const errors = [];
    let count = 0;
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.method === 'Runtime.exceptionThrown') {
            const { exceptionDetails } = message.params;
            errors.push(exceptionDetails.exception && exceptionDetails.exception.description || exceptionDetails.text);
        }
        if (!waiting.has(message.id)) return;
        waiting.get(message.id)(message);
        waiting.delete(message.id);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        waiting.set(++count, message => (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result)));
        socket.send(JSON.stringify({ id: count, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');

    /** Runs a function in the page and returns its result. */
    async function run(action, ...args) {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(${action})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
        return result.value;
    }

    async function until(action, ...args) {
        const deadline = Date.now() + 8000;
        while (Date.now() < deadline) {
            // While the page changes there is nothing to ask.
            const result = await run(action, ...args).catch(() => null);
            if (result) return result;
            await wait(50);
        }
        throw new Error(`The page never got there: ${action} ${JSON.stringify(args)}\n${await run(() => document.body.innerText.slice(0, 1500))}`);
    }

    return {
        errors, run, until, wait, send,
        size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
        async open(url) {
            // A change of the hash alone would keep the page.
            await send('Page.navigate', { url: 'about:blank' });
            await send('Page.navigate', { url });
            await until(address => location.href.split('#')[0] === address && document.readyState === 'complete' && !!document.querySelector('h1'), url.split('#')[0]);
        },
        async picture(file) {
            await wait(400);
            const { data } = await send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(file, Buffer.from(data, 'base64'));
        },
        async close() {
            const ended = new Promise(resolve => child.once('exit', resolve));
            await send('Browser.close').catch(() => { });
            await Promise.race([ended, wait(5000)]);
            child.kill();
            fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        }
    };
}
