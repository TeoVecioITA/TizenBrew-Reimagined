const http = require('http');
const https = require('https');
const url = require('url');
const tls = require('tls');

// maxBytes is optional. A larger response is cut off instead of filling the memory.
function request(address, timeoutMs, maxBytes) {
    return send(address, timeoutMs, maxBytes, {}, 0);
}

let trusted;
/**
 * Like request, but only accepts a server with a valid certificate. The service switches that check off for everything
 * else, because of an expired certificate at Samsung.
 * @param {Function} [onProgress] Called with the number of bytes received so far.
 */
request.secure = (address, timeoutMs, maxBytes, onProgress) => {
    // The certificates of the system are for companies and antivirus programs that look into the traffic.
    if (!trusted) {
        trusted = { rejectUnauthorized: true };
        try { trusted.ca = tls.getCACertificates('bundled').concat(tls.getCACertificates('system')); } catch (_) { }
    }
    return send(address, timeoutMs, maxBytes, { tls: trusted, onProgress }, 0);
};

function send(address, timeoutMs, maxBytes, settings, redirectCount) {
    return new Promise((resolve, reject) => {
        let parsed;
        try { parsed = url.parse(address); }
        catch (error) { reject(error); return; }
        const transport = parsed.protocol === 'https:' ? https : parsed.protocol === 'http:' ? http : null;
        if (!transport || !parsed.hostname) {
            reject(new Error('Unsupported request URL.'));
            return;
        }

        const options = {
            protocol: parsed.protocol,
            hostname: parsed.hostname,
            port: parsed.port || undefined,
            path: `${parsed.pathname || '/'}${parsed.search || ''}`,
            headers: { 'User-Agent': 'TizenBrewInstaller' }
        };
        if (settings.tls) Object.assign(options, settings.tls);
        const req = transport.get(options, response => {
            if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
                response.resume();
                if (redirectCount >= 5) {
                    reject(new Error('Too many redirects while downloading the release asset.'));
                    return;
                }
                const target = url.resolve(address, response.headers.location);
                if (settings.tls && parsed.protocol === 'https:' && !target.startsWith('https:')) {
                    reject(new Error('The server led to an address without encryption.'));
                    return;
                }
                send(target, timeoutMs, maxBytes, settings, redirectCount + 1).then(resolve, reject);
                return;
            }

            const chunks = [];
            let received = 0;
            response.on('data', chunk => {
                received += chunk.length;
                if (maxBytes && received > maxBytes) {
                    const error = new Error(`The response is larger than ${maxBytes} bytes.`);
                    error.code = 'RESPONSE_TOO_LARGE';
                    chunks.length = 0;
                    reject(error);
                    req.abort();
                    return;
                }
                chunks.push(chunk);
                if (settings.onProgress) settings.onProgress(received);
            });
            response.on('error', reject);
            response.on('aborted', () => reject(new Error('The connection was closed before the download finished.')));
            response.on('end', () => {
                const body = Buffer.concat(chunks);
                resolve({
                    ok: response.statusCode >= 200 && response.statusCode < 300,
                    status: response.statusCode,
                    statusText: response.statusMessage,
                    buffer: () => Promise.resolve(body),
                    json: () => {
                        try { return Promise.resolve(JSON.parse(body.toString('utf8'))); }
                        catch (error) { return Promise.reject(error); }
                    }
                });
            });
        });
        req.setTimeout(timeoutMs, () => {
            const error = new Error(`Request timed out after ${timeoutMs} ms.`);
            req.abort();
            reject(error);
        });
        req.on('error', reject);
    });
}

module.exports = request;
