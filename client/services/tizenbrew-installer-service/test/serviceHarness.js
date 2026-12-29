"use strict";

// Starts the real service in a temporary home folder, with a simulated TV.

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const JSZip = require('jszip');
const forge = require('node-forge');
const WebSocket = require('ws-new');
const { createFakeTv } = require('./fakeTv.js');
const { createP12 } = require('./stubTizen.js');
const { Events } = require('../utils/wsCommunication.js');

const PACKAGE_ID = 'xvvl3S1bvH';

function freePort() {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const port = server.address().port;
            server.close(() => resolve(port));
        });
    });
}

async function until(check, description) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        const result = await check();
        if (result) return result;
        await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out waiting for ${description}.`);
}

function createWgt(packageId = PACKAGE_ID) {
    const zip = new JSZip();
    zip.file('config.xml', `<?xml version="1.0" encoding="UTF-8"?><widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="http://example.org/test" version="1.0.0"><tizen:application id="${packageId}.Test" package="${packageId}" required_version="3.0"/><content src="index.html"/><name>Test</name></widget>`);
    zip.file('index.html', '<p>Test</p>'.repeat(2000));
    return zip.generateAsync({ type: 'base64' });
}

// Two self-signed certificates in the format the service stores.
function createConfig() {
    const password = 'test-password';
    return { authorCert: forge.util.encode64(createP12('Author', password)), distributorCert: forge.util.encode64(createP12('Distributor', password)), password };
}

const configPath = home => path.join(home, 'share', 'tizenbrewInstallerConfig.json');
const readConfig = home => JSON.parse(fs.readFileSync(configPath(home), 'utf8'));
function writeConfig(home, config) {
    fs.mkdirSync(path.join(home, 'share'), { recursive: true });
    fs.writeFileSync(configPath(home), JSON.stringify(config));
}
const listBackups = home => fs.readdirSync(path.join(home, 'share')).filter(name => name.endsWith('.backup.json'));

function requestCertificate(authPort) {
    const code = '{"access_token":"s3cr3t","userId":"u","inputEmailID":"a@example.com"}';
    return fetch(`http://127.0.0.1:${authPort}/`, { method: 'POST', body: new URLSearchParams({ code }) });
}

// Two configs with the same key are accepted by the TV as the same author.
function readAuthorKey(config) {
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(config.authorCert)), false, config.password);
    const type = forge.pki.oids.pkcs8ShroudedKeyBag;
    return forge.pki.privateKeyToPem(p12.getBags({ bagType: type })[type][0].key);
}

class Client {
    constructor(port) {
        this.events = [];
        this.socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: `http://127.0.0.1:${port}` });
        this.socket.on('message', data => this.events.push(JSON.parse(data)));
    }

    send(type, payload) {
        this.socket.send(JSON.stringify({ type, payload }));
    }

    // Resolves with the next event of this type and drops everything up to it.
    async next(type) {
        const index = await until(() => {
            const found = this.events.findIndex(event => event.type === type);
            return found === -1 ? 0 : found + 1;
        }, `event ${type}`);
        return this.events.splice(0, index)[index - 1].payload;
    }

    async connect(ip = '127.0.0.1') {
        this.send(Events.ConnectToTV, ip);
        return this.next(Events.ConnectToTV);
    }

    // Collects the status events up to the final result or error of one install.
    async result() {
        const finished = event => event.type === Events.InstallPackage || event.type === Events.Error;
        const index = await until(() => this.events.findIndex(finished) + 1, 'the install result');
        const events = this.events.splice(0, index);
        return {
            statuses: events.filter(event => event.type === Events.InstallationStatus).map(event => event.payload.replace('installStatus.', '')),
            type: events[index - 1].type,
            payload: events[index - 1].payload
        };
    }
}

async function setUp(t, tvOptions, env) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tbi-test-'));
    const port = await freePort();
    const authPort = await freePort();
    const tv = tvOptions ? createFakeTv(tvOptions) : null;
    const adbPort = tv ? await tv.listen() : await freePort();
    let output = '';
    const service = spawn(process.execPath, ['--require', path.join(__dirname, 'stubTizen.js'), path.join(__dirname, '..', 'index.js')], {
        env: Object.assign({}, process.env, { HOME: home, USERPROFILE: home, TBI_PORT: port, TBI_AUTH_PORT: authPort, TBI_ADB_PORT: adbPort, STUB_TIZEN: '1', TBI_UPDATE_CHECK: '0' }, env)
    });
    service.stdout.on('data', data => { output += data; });
    service.stderr.on('data', data => { output += data; });
    let client;
    t.after(async () => {
        if (client) client.socket.terminate();
        const exited = new Promise(resolve => service.once('exit', resolve));
        if (service.exitCode === null) {
            service.kill();
            await exited;
        }
        if (tv) await tv.close();
        fs.rmSync(home, { recursive: true, force: true });
    });
    const url = `http://127.0.0.1:${port}/__tizenbrew_reimagined/health`;
    await until(() => fetch(url).then(response => response.ok, () => false), `the service to start: ${output}`);
    client = new Client(port);
    await client.next(Events.ConnectionStatus);
    return { home, port, authPort, tv, service, client, log: () => output };
}

module.exports = {
    PACKAGE_ID, freePort, until, createWgt, createConfig, readConfig, writeConfig,
    listBackups, requestCertificate, readAuthorKey, Client, setUp
};
