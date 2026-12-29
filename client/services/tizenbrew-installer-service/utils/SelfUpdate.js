"use strict";

const { createHash } = require('crypto');
const fs = require('fs');
const { basename, dirname, join } = require('path');

const MAX_SIZE = 300 * 1024 * 1024;
const SYSTEMS = { win32: 'Windows', darwin: 'MacOS', linux: 'Linux' };
const ENDINGS = { win32: '.exe', darwin: '.zip', linux: '.tar.gz' };

/** The name that the file for this computer has in every release. */
function assetName(platform, arch) {
    return SYSTEMS[platform] ? `TizenBrew-Reimagined_${SYSTEMS[platform]}_${arch}${ENDINGS[platform]}` : null;
}

/**
 * Finds the file of a release for this computer. Without a hash from GitHub there is nothing to compare the download
 * with, so the user has to download it from the page of the release.
 */
function findAsset(release, name, downloads) {
    const asset = (release && Array.isArray(release.assets) ? release.assets : []).filter(item => item && item.name === name)[0];
    if (!name || !asset) return null;
    const digest = /^sha256:([0-9a-f]{64})$/.exec(asset.digest || '');
    const url = String(asset.browser_download_url);
    if (!digest || !(asset.size > 0) || asset.size > MAX_SIZE || !url.startsWith(downloads)) return null;
    return { name, url, size: asset.size, sha256: digest[1] };
}

/**
 * Replaces this program with a newer version, after the user agreed.
 * On Windows the new file replaces the old one itself, because a running program cannot be overwritten there.
 * @param {Function} options.getUpdate The update that was found: { version, asset }.
 * @param {Function} options.request Has to check the certificate of the server: the downloaded file is started.
 * @param {string} options.program The file that the user starts.
 * @param {string} options.directory Where the download is kept.
 * @param {Function} options.isBusy While an app is being installed on the TV, the new version waits.
 * @param {Function} options.release Has to free the ports. Called right before the new version starts.
 * @param {Function} options.onUpdate Called after every change.
 */
function createSelfUpdate(options) {
    const { platform, program, directory, spawn, log } = options;
    let state = { phase: 'idle' };
    let isRunning = false;

    function setState(next) {
        state = next;
        options.onUpdate();
    }

    function canInstall() {
        if (!program) return false;
        if (platform === 'win32') return fs.existsSync(program);
        // The new file takes the place of the old one, which only needs the right to write in the folder.
        try { fs.accessSync(dirname(program), fs.constants.W_OK); return true; } catch (_) { return false; }
    }

    /** Deletes what an earlier update left behind. A file that is still in use stays. */
    function cleanUp() {
        let names = [];
        try { names = fs.readdirSync(directory); } catch (_) { }
        names.forEach(name => { try { fs.rmSync(join(directory, name), { recursive: true, force: true }); } catch (_) { } });
    }

    async function download({ version, asset }) {
        let shown = 0;
        const response = await options.request(asset.url, 60000, asset.size, received => {
            const progress = Math.min(99, Math.floor(received / asset.size * 100));
            if (progress < shown + 2) return;
            shown = progress;
            setState({ phase: 'downloading', version, progress });
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const content = await response.buffer();
        if (content.length !== asset.size || createHash('sha256').update(content).digest('hex') !== asset.sha256) {
            throw new Error(`${asset.name} is not the file that GitHub describes.`);
        }
        fs.mkdirSync(directory, { recursive: true });
        cleanUp();
        const file = join(directory, `${version}-${asset.name}`);
        fs.writeFileSync(file, content);
        return file;
    }

    // Resolves with the output. PKG_EXECPATH would make the packaged program behave like Node.js.
    function run(command, args, settings) {
        return new Promise((resolve, reject) => {
            const child = spawn(command, args, Object.assign({ stdio: ['ignore', 'pipe', 'pipe'] }, settings));
            let output = '';
            const timer = setTimeout(() => child.kill(), 60000);
            [child.stdout, child.stderr].forEach(stream => stream.on('data', data => { output += data; }));
            child.on('error', reject);
            child.on('close', code => {
                clearTimeout(timer);
                if (code === 0) resolve(output);
                else reject(new Error(`${basename(command)} ended with ${code}: ${output.trim().slice(-300)}`));
            });
        });
    }
    const START = 'unset PKG_EXECPATH; exec "$0"';

    async function unpack(file, { version, asset }) {
        const folder = join(directory, 'files');
        fs.mkdirSync(folder, { recursive: true });
        if (platform === 'darwin') await run('/usr/bin/unzip', ['-q', '-o', file, '-d', folder]);
        else await run('tar', ['-xzf', file, '-C', folder]);
        const unpacked = join(folder, asset.name.slice(0, -ENDINGS[platform].length));
        // Copied next to the program first, because a file can only be exchanged at once on the same disk.
        const next = `${program}.new`;
        fs.copyFileSync(unpacked, next);
        fs.chmodSync(next, 0o755);
        try {
            const output = await run('/bin/sh', ['-c', START, next], { env: Object.assign({}, options.env, { TBI_PRINT_VERSION: '1' }) });
            if (output.trim().split('\n').pop() !== version) throw new Error(`The new version does not start on this computer: ${output.trim().slice(-300)}`);
        } catch (error) {
            fs.unlinkSync(next);
            throw error;
        }
        return next;
    }

    // The new version takes over the terminal. This process only waits for its end, so that the terminal stays busy.
    function restart() {
        const env = Object.assign({}, options.env, { TBI_RESTARTED: '1' });
        return options.release().then(() => {
            const child = spawn('/bin/sh', ['-c', START, program], { stdio: 'inherit', env });
            ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(signal => process.on(signal, () => child.kill(signal)));
            child.on('error', error => {
                console.error(`\n  The new version did not start: ${error.message}\n  Start TizenBrew Reimagined again.\n`);
                process.exit(1);
            });
            child.on('exit', code => process.exit(code === null ? 0 : code));
        });
    }

    async function waitUntilIdle(version) {
        while (options.isBusy()) {
            if (state.phase !== 'waiting') setState({ phase: 'waiting', version });
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }

    async function install(update) {
        const { version } = update;
        setState({ phase: 'downloading', version, progress: 0 });
        log('INFO', `Updating to version ${version}.`);
        const file = await download(update);
        if (platform === 'win32') {
            await waitUntilIdle(version);
            setState({ phase: 'restarting', version });
            await new Promise((resolve, reject) => {
                const child = spawn(file, ['--update', program], { detached: true, stdio: 'ignore', cwd: directory });
                child.on('error', reject);
                child.on('spawn', resolve);
                child.unref();
            });
            // The new file closes this program. When it is still here after a minute, something went wrong.
            await new Promise(resolve => setTimeout(resolve, options.restartTimeout || 60000));
            throw new Error('The new version did not take over.');
        }
        const next = await unpack(file, update);
        await waitUntilIdle(version);
        setState({ phase: 'restarting', version });
        fs.renameSync(next, program);
        await restart();
    }

    /** Returns false when there is nothing to install, or when it is already being installed. */
    function start() {
        const update = options.getUpdate();
        if (isRunning || !update || !update.asset || !canInstall()) return false;
        isRunning = true;
        install(update).catch(error => {
            isRunning = false;
            log('ERROR', `The update to version ${update.version} failed: ${error.message}`);
            setState({ phase: 'failed', version: update.version });
        });
        return true;
    }

    return { start, canInstall, cleanUp: () => { if (!isRunning) cleanUp(); }, getState: () => state };
}

module.exports = { createSelfUpdate, findAsset, assetName };
