"use strict";

/**
 * A TV that only exists on this computer: enough of Samsung's ADB service to test the installer without hardware.
 * Standalone: node test/fakeTv.js --port 26199 [--delay 600] [--tizen 6.0] [--mode <mode>]
 *
 * Modes:
 *   normal                 everything works
 *   empty                  the install command ends without output
 *   silent                 the install command never answers
 *   reset                  closes every connection at once, like a TV with another Host PC IP
 *   silent-sysinfo         never reports its Tizen version
 *   transfer-fails         refuses the file
 *   packages-only          refuses files outside the folder for packages
 *   certificate-invalid    refuses the package's certificate
 *   uninstall-fails        refuses to uninstall
 *   no-list                does not list its apps
 *   drop-after-uninstall   restarts after an uninstall: loses connections and temporary files, then works normally
 *   drop-during-uninstall  the same, but before it reports the uninstall result
 *
 * TizenBrew (xvvl3S1bvH) starts out installed with an old certificate, so its first install fails with
 * "Author certificate not match" until it is uninstalled.
 */

const net = require('net');

const COMMANDS = { CNXN: 0x4e584e43, OPEN: 0x4e45504f, OKAY: 0x59414b4f, CLSE: 0x45534c43, WRTE: 0x45545257 };
const NAMES = Object.keys(COMMANDS).reduce((names, name) => Object.assign(names, { [COMMANDS[name]]: name }), {});

function encodePacket(name, arg1, arg2, data) {
    const body = data ? Buffer.from(data) : Buffer.alloc(0);
    const header = Buffer.alloc(24);
    let sum = 0;
    for (const byte of body) sum = (sum + byte) >>> 0;
    header.writeUInt32LE(COMMANDS[name], 0);
    header.writeUInt32LE(arg1, 4);
    header.writeUInt32LE(arg2, 8);
    header.writeUInt32LE(body.length, 12);
    header.writeUInt32LE(sum, 16);
    header.writeUInt32LE((COMMANDS[name] ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([header, body]);
}

function createFakeTv(options) {
    const settings = Object.assign({ port: 0, host: '127.0.0.1', delay: 20, tizen: '6.0', sysinfoDelay: 0, mode: 'normal', log: () => { } }, options);
    const installed = Object.assign({ xvvl3S1bvH: 'old' }, settings.installed);
    const files = {};
    const commands = [];
    const sockets = new Set();
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

    function sysinfo() {
        const info = Buffer.alloc(64 * 6);
        ['FakeTV', 'Samsung', 'Tizen', settings.tizen].forEach((value, index) => info.write(value, 64 * index));
        return info;
    }

    function restart() {
        settings.mode = 'normal';
        Object.keys(files).forEach(name => delete files[name]);
        settings.log('Restarting');
        sockets.forEach(socket => socket.destroy());
    }

    async function install(write, packageId, packagePath) {
        await write(`install ${packageId} package_path ${packagePath}\n`);
        await write(`app_id[${packageId}] install start\n`);
        for (const percent of [10, 20]) await write(`app_id[${packageId}] installing[${percent}]\n`);
        if (!files[packagePath] || !files[packagePath].length) {
            await write(`app_id[${packageId}] install failed[118, -1], reason: Package file not found : \n`);
        } else if (settings.mode === 'certificate-invalid') {
            await write(`app_id[${packageId}] install failed[118, -12], reason: Check certificate error : :Invalid certificate chain with certificate in signature.:<-3> : \n`);
        } else if (installed[packageId] === 'old') {
            // Split in the middle of words, as TCP does.
            await write(`app_id[${packageId}] install fai`);
            await write('led[118, -11], reason: Author certificate not ma');
            await write('tch : \n');
        } else {
            for (const percent of [50, 90]) await write(`app_id[${packageId}] installing[${percent}]\n`);
            installed[packageId] = 'current';
            await write(`app_id[${packageId}] install completed\n`);
        }
        await write('spend ti');
        await write('me for wascmd is [2122]ms\n');
    }

    // The format of a real TV. Two apps come from Samsung's store, the others were installed by hand.
    async function list(write) {
        const block = fields => `${'-'.repeat(93)}\n${Object.keys(fields).map(key => `--------------${key.padEnd(36)}=${fields[key]}-------------\n`).join('')}${'-'.repeat(93)}\n`;
        const apps = [
            { app_id: '3201907018807', app_title: 'Netflix', app_version: '70.23.15090', install_date: '2023-12-15 16:20:06', app_tizen_id: 'org.tizen.netflix-app', app_size: '38658376', is_removable: '1' },
            { app_id: '111299001912', app_title: 'YouTube', app_version: '2.1.513', install_date: '2025-05-04 14:03:32', app_tizen_id: '9Ur5IzDKqV.TizenYouTube', app_size: '73728', is_removable: '0' }
        ].concat(Object.keys(installed).map(id => ({
            app_id: id, app_title: settings.titles && settings.titles[id] || '', app_version: settings.versions && settings.versions[id] || '1.0.0',
            install_date: '2026-10-26 10:55:40', app_tizen_id: `${id}.App`, app_size: '1642498', is_removable: '1'
        })));
        await write(`get app list...\napps count: ${apps.length}\n`);
        for (const app of apps) await write(block(app));
        await write('spend time for wascmd is [82]ms\n');
    }

    async function uninstall(write, packageId) {
        await write(`uninstall ${packageId}\n`);
        if (settings.mode === 'uninstall-fails' || !installed[packageId]) await write(`app_id[${packageId}] uninstall failed[132]\n`);
        else {
            await write(`app_id[${packageId}] uninstalling[50]\n`);
            delete installed[packageId];
            if (settings.mode === 'drop-during-uninstall') {
                restart();
                return;
            }
            await write(`app_id[${packageId}] uninstall completed\n`);
        }
        await write('spend time for wascmd is [640]ms\n');
        if (settings.mode === 'drop-after-uninstall') restart();
    }

    function receiveSync(stream, write, close) {
        // Requests are an ID, a length and that many bytes. DONE carries a timestamp instead of a length.
        while (stream.input.length >= 8) {
            const id = stream.input.toString('ascii', 0, 4);
            const length = id === 'DONE' || id === 'QUIT' ? 0 : stream.input.readUInt32LE(4);
            if (stream.input.length < 8 + length) return;
            const body = stream.input.slice(8, 8 + length);
            stream.input = stream.input.slice(8 + length);
            if (id === 'STAT') write(Buffer.concat([Buffer.from('STAT'), Buffer.alloc(12)]));
            else if (id === 'SEND') {
                stream.path = body.toString().replace(/,\d+$/, '');
                stream.parts = [];
            } else if (id === 'DATA') stream.parts.push(Buffer.from(body));
            else if (id === 'DONE' && settings.mode === 'transfer-fails') write(Buffer.concat([Buffer.from('FAIL'), Buffer.from([4, 0, 0, 0]), Buffer.from('nope')]));
            else if (id === 'DONE' && settings.mode === 'packages-only' && !stream.path.startsWith('/home/owner/share/tmp/sdk_tools/')) {
                const reason = Buffer.from('You cannot push files to this path');
                write(Buffer.concat([Buffer.from('FAIL'), Buffer.from([reason.length, 0, 0, 0]), reason]));
            } else if (id === 'DONE') {
                files[stream.path] = Buffer.concat(stream.parts);
                settings.log(`Received ${stream.path} (${files[stream.path].length} bytes)`);
                write(Buffer.concat([Buffer.from('OKAY'), Buffer.alloc(4)]));
            } else if (id === 'QUIT') close();
        }
    }

    const server = net.createServer(socket => {
        const streams = {};
        let nextId = 1;
        let input = Buffer.alloc(0);
        sockets.add(socket);
        socket.on('close', () => sockets.delete(socket));
        socket.on('error', () => { });
        if (settings.mode === 'reset') {
            socket.end();
            return;
        }
        const send = (name, arg1, arg2, data) => { if (!socket.destroyed) socket.write(encodePacket(name, arg1, arg2, data)); };

        function open(remoteId, service) {
            const id = nextId++;
            const stream = { input: Buffer.alloc(0), path: null, parts: [] };
            streams[id] = stream;
            commands.push(service);
            settings.log(`> ${service}`);
            const writeNow = data => send('WRTE', id, remoteId, data);
            const write = data => wait(settings.delay).then(() => writeNow(data));
            const close = () => {
                delete streams[id];
                send('CLSE', id, remoteId);
            };
            send('OKAY', id, remoteId);

            if (service === 'sync:') {
                stream.receive = () => receiveSync(stream, writeNow, close);
                return;
            }
            const installMatch = /^shell:0 vd_appinstall (\S+) (\S+)$/.exec(service);
            const uninstallMatch = /^shell:0 vd_appuninstall (\S+)$/.exec(service);
            if (service === 'sysinfo:' && settings.mode === 'silent-sysinfo') return;
            if (service === 'sysinfo:') {
                const info = sysinfo();
                wait(settings.sysinfoDelay).then(() => write(info.slice(0, 200))).then(() => write(info.slice(200))).then(close);
            } else if (service === 'shell:0 vd_applist' && settings.mode !== 'no-list') list(write).then(close);
            else if (service === 'shell:0 getduid') write('FAKEDUID12345\n').then(close);
            else if (installMatch && settings.mode === 'empty') wait(settings.delay).then(close);
            else if (installMatch && settings.mode === 'silent') return;
            else if (installMatch) install(write, installMatch[1], installMatch[2]).then(close);
            else if (uninstallMatch) uninstall(write, uninstallMatch[1]).then(close);
            else write(`/bin/sh: ${service.replace(/^shell:0 /, '')}: not found\n`).then(close);
        }

        socket.on('data', chunk => {
            input = Buffer.concat([input, chunk]);
            while (input.length >= 24) {
                const length = input.readUInt32LE(12);
                if (input.length < 24 + length) return;
                const name = NAMES[input.readUInt32LE(0)];
                const arg1 = input.readUInt32LE(4);
                const arg2 = input.readUInt32LE(8);
                const data = input.slice(24, 24 + length);
                input = input.slice(24 + length);
                if (name === 'CNXN') send('CNXN', 0x01000000, 4096, 'device::FakeTV\0');
                else if (name === 'OPEN') open(arg1, data.toString().replace(/\0+$/, ''));
                else if (name === 'WRTE') {
                    send('OKAY', arg2, arg1);
                    const stream = streams[arg2];
                    if (stream && stream.receive) {
                        stream.input = Buffer.concat([stream.input, data]);
                        stream.receive();
                    }
                }
            }
        });
    });

    return {
        settings,
        installed,
        files,
        commands,
        listen: () => new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(settings.port, settings.host, () => resolve(server.address().port));
        }),
        dropConnections: () => sockets.forEach(socket => socket.destroy()),
        close: () => new Promise(resolve => {
            sockets.forEach(socket => socket.destroy());
            server.close(() => resolve());
        })
    };
}

module.exports = { createFakeTv };

if (require.main === module) {
    const readOption = (name, fallback) => {
        const index = process.argv.indexOf(`--${name}`);
        return index === -1 ? fallback : process.argv[index + 1];
    };
    const tv = createFakeTv({
        port: Number(readOption('port', 26199)),
        delay: Number(readOption('delay', 600)),
        tizen: readOption('tizen', '6.0'),
        mode: readOption('mode', 'normal'),
        log: message => console.log(message)
    });
    tv.listen().then(port => console.log(`Fake TV (Tizen ${tv.settings.tizen}, mode ${tv.settings.mode}) is listening on 127.0.0.1:${port}`), error => {
        console.error(error.message);
        process.exit(1);
    });
}
