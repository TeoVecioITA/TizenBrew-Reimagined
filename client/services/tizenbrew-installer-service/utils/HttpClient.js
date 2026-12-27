const http = require('http');
const https = require('https');
const url = require('url');

function request(address, timeoutMs, redirectCount) {
    redirectCount = redirectCount || 0;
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
        const req = transport.get(options, response => {
            if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
                response.resume();
                if (redirectCount >= 5) {
                    reject(new Error('Too many redirects while downloading the release asset.'));
                    return;
                }
                request(url.resolve(address, response.headers.location), timeoutMs, redirectCount + 1).then(resolve, reject);
                return;
            }

            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('error', reject);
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
