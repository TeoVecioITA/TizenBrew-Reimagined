"use strict";

/**
 * Preloaded into the service (node --require) so that the marketplace works offline and with a test key.
 * STUB_MARKET is a folder with key.pem, resolved.json.signed and the package files.
 * A file named "latest" answers for the latest GitHub release of every repository.
 */

const Module = require('module');
const fs = require('fs');
const path = require('path');

const folder = process.env.STUB_MARKET;
if (folder) {
    const load = Module._load;
    Module._load = function (id) {
        if (/marketplaceKey\.js$/.test(id)) return { MARKETPLACE_PUBLIC_KEY: fs.readFileSync(path.join(folder, 'key.pem'), 'utf8') };
        if (!/HttpClient\.js$/.test(id)) return load.apply(this, arguments);
        const request = async address => {
            console.log(`STUB request ${address}`);
            const file = path.join(folder, path.basename(address));
            const found = fs.existsSync(file);
            return { ok: found, status: found ? 200 : 404, buffer: async () => fs.readFileSync(file), json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
        };
        request.secure = request;
        return request;
    };
}
