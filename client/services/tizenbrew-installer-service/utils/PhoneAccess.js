"use strict";

const { createHash, randomBytes, randomInt, timingSafeEqual } = require('crypto');
const http = require('http');

const MAX_WRONG = 8;
const MAX_BODY = 1024;
const COOKIE = 'tizenbrew-phone';

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const isSame = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());

function pinPage(texts, isWrong) {
    const t = key => escapeHtml(texts[key] || '');
    return `<!doctype html><html lang="${escapeHtml(texts.lang || 'en')}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TizenBrew Reimagined</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1120;color:#e2e8f0;font:16px/1.5 system-ui,sans-serif}form{width:min(320px,86vw);text-align:center}h1{font-size:22px;margin:0 0 8px}p{color:#94a3b8;margin:0 0 20px}.wrong{color:#fca5a5}input,button{box-sizing:border-box;width:100%;min-height:52px;border-radius:12px;border:1px solid #334155;font:inherit}input{background:#0f172a;color:#fff;text-align:center;font-size:26px;letter-spacing:.3em}button{margin-top:12px;background:#0891b2;border:0;color:#fff;font-weight:600}</style>
<form method="post" action="/pin"><h1>${t('title')}</h1><p${isWrong ? ' class="wrong" role="alert"' : ''}>${t(isWrong ? 'wrong' : 'text')}</p><input name="pin" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" autofocus required aria-label="PIN"><button>${t('button')}</button></form></html>`;
}

/**
 * Opens the page to phones of the home network while the user wants it. A phone needs the PIN that the computer shows.
 * Everything is forgotten when it is switched off or the program ends.
 * @param {Function} options.serve Handles the requests of a phone that entered the PIN.
 * @param {Function} options.upgrade Handles its WebSocket.
 * @param {Function} options.onUpdate Called after every change.
 */
function createPhoneAccess(options) {
    const { log } = options;
    let current = null;
    let problem = null;

    const getState = () => ({
        active: Boolean(current), address: current && `http://${current.host}:${current.port}/`,
        pin: current && current.pin, phones: current ? current.sockets.size : 0, problem
    });

    function isKnown(request, run) {
        const cookies = String(request.headers.cookie || '').split(/;\s*/);
        const given = cookies.filter(item => item.indexOf(`${COOKIE}=`) === 0).map(item => item.slice(COOKIE.length + 1))[0];
        return Boolean(given) && run.tokens.some(token => isSame(token, given));
    }

    // A page of another website that points its own name at this computer still sends that name.
    const isOwnHost = (request, run) => request.headers.host === `${run.host}:${run.port}`;

    function readPin(request) {
        return new Promise(resolve => {
            let body = '';
            request.on('data', chunk => {
                body += chunk;
                if (body.length > MAX_BODY) request.destroy();
            });
            request.on('error', () => resolve(''));
            request.on('close', () => resolve(''));
            request.on('end', () => resolve(new URLSearchParams(body).get('pin') || ''));
        });
    }

    // Only the page itself. The folder with the program is not for other devices, whatever way the address is written.
    function isPage(url) {
        try {
            const path = decodeURIComponent(url.split('?')[0]);
            return /^\/ui\/dist\//.test(path) && !/\.\.|[\\%]/.test(path);
        } catch (_) { return false; }
    }

    async function handle(request, response, run) {
        if (!isOwnHost(request, run)) {
            response.writeHead(403).end();
            return;
        }
        if (isKnown(request, run)) {
            if (request.url === '/' || request.url === '/pin') response.writeHead(303, { Location: '/ui/dist/index.html/desktop' }).end();
            else if (request.method === 'GET' && isPage(request.url)) options.serve(request, response);
            else response.writeHead(404).end();
            return;
        }
        let isWrong = false;
        if (request.method === 'POST' && request.url === '/pin') {
            const pin = await readPin(request);
            if (current !== run) return;
            if (isSame(pin.trim(), run.pin)) {
                const token = randomBytes(32).toString('hex');
                run.tokens.push(token);
                run.wrong = 0;
                log('INFO', 'A phone entered the PIN.');
                response.writeHead(303, { 'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/`, Location: '/ui/dist/index.html/desktop' }).end();
                return;
            }
            isWrong = true;
            run.wrong += 1;
            if (run.wrong >= MAX_WRONG) {
                log('WARNING', 'Phone access was switched off after too many wrong PINs.');
                response.writeHead(403).end();
                stop('too-many');
                return;
            }
        }
        response.writeHead(isWrong ? 403 : 200, {
            'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"
        }).end(pinPage(run.texts, isWrong));
    }

    function start(host, port, texts) {
        stop();
        if (!host) {
            problem = 'no-network';
            options.onUpdate();
            return;
        }
        const run = { host, port, texts, pin: String(randomInt(0, 1000000)).padStart(6, '0'), tokens: [], wrong: 0, sockets: new Set() };
        const server = http.createServer((request, response) => {
            handle(request, response, run).catch(error => {
                log('WARNING', `Phone access: ${error.message}`);
                if (!response.headersSent) response.writeHead(500);
                response.end();
            });
        });
        run.server = server;
        server.on('upgrade', (request, socket, head) => {
            if (!isOwnHost(request, run) || !isKnown(request, run)) {
                socket.destroy();
                return;
            }
            run.sockets.add(socket);
            socket.on('close', () => {
                run.sockets.delete(socket);
                if (current === run) options.onUpdate();
            });
            options.upgrade(request, socket, head);
            options.onUpdate();
        });
        server.on('error', error => {
            log('WARNING', `Phone access could not start: ${error.message}`);
            if (current === run || !current) stop('port');
        });
        server.listen(port, host, () => {
            run.port = server.address().port;
            current = run;
            log('INFO', 'Phone access was switched on.');
            options.onUpdate();
        });
    }

    function stop(reason) {
        const run = current;
        current = null;
        problem = reason || null;
        if (run) {
            run.server.close();
            run.sockets.forEach(socket => socket.destroy());
            if (run.server.closeAllConnections) run.server.closeAllConnections();
            log('INFO', 'Phone access was switched off.');
        }
        if (run || reason) options.onUpdate();
    }

    return { start, stop, getState };
}

module.exports = { createPhoneAccess };
