"use strict";

/**
 * The page on which a Samsung TV describes itself (port 8001 on a real TV).
 * Standalone: node test/fakeTvInfo.js --port 28001 [--host 127.0.0.2] [--mode 0|1] [--ip 192.168.1.20] [--name "TV"]
 * Change it while it runs: http://<host>:<port>/set?mode=1&ip=127.0.0.1
 */

const http = require('http');

function createFakeTvInfo(options) {
    const device = Object.assign({ type: 'Samsung SmartTV', id: 'uuid:fake-tv', name: '[TV] Fake', modelName: 'FAKE55', developerMode: '0', developerIP: '0.0.0.0' }, options);
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://tv');
        if (url.pathname === '/set') {
            if (url.searchParams.has('mode')) device.developerMode = url.searchParams.get('mode');
            if (url.searchParams.has('ip')) device.developerIP = url.searchParams.get('ip');
        }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ device, id: device.id, name: device.name }));
    });
    return {
        device,
        listen: (port, host) => new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(port || 0, host || '127.0.0.1', () => resolve(server.address().port));
        }),
        close: () => new Promise(resolve => server.close(resolve))
    };
}

module.exports = { createFakeTvInfo };

if (require.main === module) {
    const read = (name, fallback) => {
        const index = process.argv.indexOf(`--${name}`);
        return index === -1 ? fallback : process.argv[index + 1];
    };
    const tv = createFakeTvInfo({ developerMode: read('mode', '0'), developerIP: read('ip', '0.0.0.0'), name: read('name', '[TV] Fake') });
    tv.listen(Number(read('port', '28001')), read('host', '127.0.0.1')).then(port => console.log(`The fake TV describes itself on port ${port}`));
}
