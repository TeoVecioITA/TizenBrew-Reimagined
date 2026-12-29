"use strict";

const isTV = typeof tizen !== 'undefined';
// The root certificates of older TVs no longer work, so a TV cannot check the servers. A computer checks all of them.
if (isTV) process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
else delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;

// An update asks its new file for its version, to see whether it starts on this computer at all.
if (!isTV && process.env.TBI_PRINT_VERSION === '1') {
    console.log(require('./package.json').version);
    process.exit(0);
}

module.exports.onStart = function () {
    const express = require('express');
    const http = require('http');
    const request = require('./utils/HttpClient.js');
    const adbhost = require('adbhost');
    const { readConfig, writeConfig, hasCertificates, backupConfig } = require('./utils/configuration.js');
    const { fetchLatestRelease, fetchRelease, fetchReleases } = require('./utils/GitHubAPI.js');
    const { createSamsungCertificate, findReusableAuthor, resignPackage } = require('./utils/SamsungCertificateCreation.js');
    const { writeFileSync, readFileSync, readdirSync, statSync, mkdirSync, existsSync, appendFileSync, unlinkSync } = require('fs');
    const { setValue, getDuid } = require('./utils/Buxton2.js');
    const { join, dirname, basename } = require('path');
    const { parsePackage, installPackage, uninstallPackage } = require('./utils/PackageInstallation.js');
    const { Connection, Events } = require('./utils/wsCommunication.js');
    const { homedir, hostname, release: systemRelease, userInfo } = require('os');
    const AccessInfoHTMLPage = require('./utils/HTMLPage.js');
    const PushFile = require('./utils/FilePusher.js');
    const { runCommand, outputToText } = require('./utils/AdbShell.js');
    const { isAllowedOrigin } = require('./utils/OriginPolicy.js');
    const { createMarketplace } = require('./utils/Marketplace.js');
    const { createTvDiscovery, readTvInfo, isPortOpen } = require('./utils/TvDiscovery.js');
    const { isIP } = require('net');
    const { createBackup, openBackup, readExpiry } = require('./utils/CertificateBackup.js');
    const { createLibrary, toText } = require('./utils/Library.js');
    const { readAppList, describeApps, OWN_APPS } = require('./utils/TvApps.js');
    const { createInstallQueue } = require('./utils/InstallQueue.js');
    const { createUploads } = require('./utils/Uploads.js');
    const { shouldOpenBrowser, openBrowser } = require('./utils/BrowserLauncher.js');
    const { createHash } = require('crypto');
    const { spawn } = require('child_process');
    const { createFinalCheck } = require('./utils/FinalCheck.js');
    const { createUpdateCheck } = require('./utils/UpdateCheck.js');
    const { createSelfUpdate, assetName } = require('./utils/SelfUpdate.js');
    const { findGameHost } = require('./utils/GameHost.js');
    const { buildDiagnostics, buildReport } = require('./utils/Diagnostics.js');
    const { getNetwork, localAddressFor } = require('./utils/NetworkInfo.js');
    const { trustSystemCertificates } = require('./utils/SecureConnections.js');
    const { checkConnection } = require('./utils/ConnectionCheck.js');
    const { createVersions } = require('./utils/Versions.js');
    const { within } = require('./utils/TvApps.js');
    const { saveAppList } = require('./utils/AppList.js');
    const { createPhoneAccess } = require('./utils/PhoneAccess.js');
    const bundle = require('./utils/bundle.json');
    const appVersion = require('./package.json').version;
    // The Windows launcher passes the hash of the service, which also tells two builds of one version apart.
    const buildId = /^[0-9a-f]{64}$/.test(process.env.TBI_BUILD || '') ? process.env.TBI_BUILD : '';
    const {
        createInstallerError, toInstallerError, toPayload, toLogLine, redact, isValidPackageId,
        classifyConnectionError, classifyDownloadError
    } = require('./utils/InstallerError.js');

    function readPort(name, fallback) {
        const port = Number.parseInt(process.env[name] || '', 10);
        return port > 0 && port < 65536 ? port : fallback;
    }
    const uiPort = readPort('TBI_PORT', 8091);
    const authPort = readPort('TBI_AUTH_PORT', 4794);
    const adbPort = readPort('TBI_ADB_PORT', 26101);
    const configuredCertificateTimeout = Number.parseInt(process.env.TBI_CERTIFICATE_TIMEOUT_MS || '', 10);
    const certificateTimeout = configuredCertificateTimeout > 0 ? configuredCertificateTimeout : 180000;
    const ownPackageId = 'xvvl3S1bTI';
    const tizenBrewPackageId = 'xvvl3S1bvH';
    const installerRepo = 'reisxd/TizenBrewInstaller';
    const ownRepo = 'TeoVecioITA/TizenBrew-Reimagined';
    const phonePort = readPort('TBI_PHONE_PORT', 8092);
    const tvApiPort = readPort('TBI_TV_API_PORT', 8001);
    const gameHostPort = readPort('TBI_GAME_HOST_PORT', 47989);
    const repoPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
    // Buffer.alloc is checked on purpose: before Node 4.5 Buffer.from exists but is Uint8Array.from.
    const decodeBase64 = value => Buffer.alloc ? Buffer.from(value, 'base64') : new Buffer(value, 'base64');
    const encodeBinary = value => (Buffer.alloc ? Buffer.from(value, 'binary') : new Buffer(value, 'binary')).toString('base64');

    const logFile = join(homedir(), '.tizenbrew-installer', 'logs', 'installer.log');
    function log(level, message) {
        const line = `${new Date().toISOString()} [${level}] ${String(message).replace(/[\r\n]+/g, ' ')}\n`;
        console.log(line.replace(/\s+$/, ''));
        try {
            mkdirRecursive(dirname(logFile));
            appendFileSync(logFile, line, { encoding: 'utf8' });
        } catch (_) {
            console.warn(`${new Date().toISOString()} [WARNING] Could not write diagnostic log.`);
        }
    }
    log('INFO', 'Installer service started.');
    if (!isTV) trustSystemCertificates();
    const dataDirectory = join(homedir(), '.tizenbrew-installer');
    const versions = createVersions({ directory: join(dataDirectory, 'versions'), log });
    const queueFile = join(dataDirectory, 'queue.json');
    // The Windows program puts the list that was opened with a double click here.
    const openedListFile = process.env.TBI_OPEN_DIR ? join(process.env.TBI_OPEN_DIR, 'open.tbapps') : null;
    const permissions = new Map();
    const market = createMarketplace({ request, secureRequest: request.secure, log, cacheDir: join(homedir(), '.tizenbrew-installer', 'market') });

    let WebSocket;
    let adbClient;
    let connectionPromise = null;
    let activeDeviceIp = null;
    let reconnectEnabled = false;
    let reconnectTimer = null;
    let reconnectAttempt = 0;
    let installInProgress = false;
    let certificateAttempt = null;
    // Sent to every UI that connects. The ID keeps rising across restarts, so a UI can tell which outcome it already showed.
    let jobState = { id: 0, running: false, kind: null, status: null };
    let platformRequest = null;
    // The last install refused because of a different author certificate, kept with its file so that it can be
    // repeated without a second download, also after the old app was already removed.
    let mismatchedInstall = null;
    let connectionState = { status: 'DISCONNECTED', ip: null, attempt: 0 };
    const wsClients = new Set();
    const configuredReconnectLimit = Number.parseInt(process.env.TBI_MAX_RECONNECT_ATTEMPTS || '5', 10);
    const maxReconnectAttempts = Number.isFinite(configuredReconnectLimit) ? Math.max(0, Math.min(20, configuredReconnectLimit)) : 5;
    let canConnectToDevice = null;
    let isConnected = false;
    // The UIs that wait for a TV. The network is only searched for them.
    const discoveryClients = new Set();
    const discovery = createTvDiscovery({
        log,
        adbPort,
        apiPort: tvApiPort,
        hosts: process.env.TBI_SCAN_HOSTS ? process.env.TBI_SCAN_HOSTS.split(',') : null,
        isPaused: () => isConnected || Boolean(connectionPromise) || installInProgress,
        onUpdate: state => {
            discoveryClients.forEach(client => client.send(client.Event(Events.DiscoverTVs, state)));
            // A saved TV is followed when the router gave it another address.
            if (state.tvs.filter(tv => library.moveTv(tv.id, tv.ip)).length) sendSavedTvs();
        }
    });
    const library = createLibrary({ file: join(homedir(), '.tizenbrew-installer', 'library.json'), log });
    // The connected TV as { ip, promise, tv }. Its entry in the library is only known once it answered.
    let connectedTv = null;
    // The apps the last list offered for removal, so that no other package can be removed.
    let managedApps = { tvId: null, ids: [] };
    const releases = new Map();
    const updateCheck = createUpdateCheck({
        request: request.secure,
        repo: ownRepo,
        version: appVersion,
        assetName: assetName(process.platform, process.arch),
        // Tests use a server of their own on this computer.
        api: /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.TBI_UPDATE_API || '') ? process.env.TBI_UPDATE_API : undefined,
        log
    });
    // Started from the source code there is no file to replace.
    const selfUpdate = createSelfUpdate({
        platform: process.platform,
        program: !process.pkg ? null : process.platform === 'win32' ? process.env.TBI_LAUNCHER : process.execPath,
        directory: join(homedir(), '.tizenbrew-installer', 'update'),
        env: process.env,
        request: request.secure,
        getUpdate: updateCheck.getUpdate,
        isBusy,
        release: releasePorts,
        onUpdate: () => broadcast(Events.AppInfo, describeApp(), isComputer),
        spawn,
        log
    });
    const uploads = createUploads();
    function readSavedQueue() {
        try { return JSON.parse(readFileSync(queueFile, 'utf8')); } catch (_) { return []; }
    }
    const queue = createInstallQueue({
        saved: isTV ? [] : readSavedQueue(),
        save: open => {
            try { writeFileSync(queueFile, JSON.stringify(open)); }
            catch (error) { log('WARNING', `The install queue could not be saved: ${error.message}`); }
        },
        currentTv: () => isConnected && connectedTv && connectedTv.tv ? connectedTv.tv.id : null,
        switchTo: switchToTv,
        isBusy: () => installInProgress,
        isConnected: () => Boolean(adbClient && isConnected),
        current: () => {
            const file = jobState.marketFile || jobState.uploadId || jobState.repo;
            return jobState.running && file ? { file, label: jobState.label || file } : null;
        },
        start: file => {
            if (uploads.isUpload(file)) startUpload(file, true);
            // The name of a marketplace file never has a slash.
            else if (repoPattern.test(file)) startRepository(file, true);
            else runJob({ kind: 'install', marketFile: file, queued: true }, () => installFromMarket(file));
        },
        onUpdate: state => {
            uploads.follow(state.items);
            broadcast(Events.InstallQueue, state);
        }
    });
    const finalCheck = createFinalCheck({
        readInfo: ip => readTvInfo(ip, tvApiPort, 3000),
        isConnected: ip => isConnected && activeDeviceIp === ip,
        onUpdate: state => {
            broadcast(Events.FinalCheck, state);
            if (finalCheck.expectsDisconnect(activeDeviceIp) && !isConnected && !connectionPromise) stopExpecting();
        }
    });
    if (process.version === 'v4.4.3') {
        WebSocket = require('ws-old');
    } else {
        WebSocket = require('ws-new');
    }

    const app = express();
    app.get('/__tizenbrew_reimagined/health', (_, res) => res.type('text/plain').send('tizenbrew-reimagined-service-v5'));
    // Tells an app that is started later whether this one is the same version, and whether it can be stopped now.
    app.get('/__tizenbrew_reimagined/info', (_, res) => {
        res.type('text/plain').send([appVersion, buildId, isBusy() ? 'busy' : 'idle', wsClients.size].join('\n'));
    });
    if (!isTV) {
        // Enable static file serving for frontend
                log('INFO', 'Local installer UI is listening on port ' + uiPort + '.');
        if (existsSync(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`)) {
            app.use(express.static(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`));
        } else app.use(express.static(join(__dirname, '../../')));
    }

    // Pages are routed in the browser, so reloading any of them has to return the same document.
    app.get('/ui/dist/index.html/:page', (_, res) => {
        if (existsSync(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`)) {
            res.sendFile(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client/ui/dist/index.html`);
        } else res.sendFile((join(__dirname, '../../ui/dist/index.html')));
    });

    const platformMajor = isTV && Number(tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version').split('.')[0]);
    const isTizen3 = isTV && tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version').startsWith('3.0');
    // The pages on a phone, which may do less than the one on this computer.
    const phoneClients = new WeakSet();
    const isComputer = client => !phoneClients.has(client);
    // Once a phone was let in, it may have chosen the TV or the app of any job.
    let wasPhoneUsed = false;
    const wsServer = new WebSocket.Server({
        noServer: true,
        // The files chosen on a computer arrive in one message. The default of 100 MB is too small for some of them.
        maxPayload: (isTV ? 100 : 300) * 1024 * 1024,
        verifyClient: info => {
            // A phone was already checked, but a page of another website must not use its access either.
            const allowed = isAllowedOrigin(info.origin, info.req.headers.host, isTV);
            if (!allowed) log('WARNING', `Rejected a WebSocket connection from origin ${String(info.origin).slice(0, 200)}.`);
            return allowed;
        }
    });

    const opensBrowser = !isTV && shouldOpenBrowser(process.platform, Boolean(process.pkg), process.env);
    const pageUrl = `http://127.0.0.1:${uiPort}/ui/dist/index.html/desktop`;
    let isOpenedTwice = false;
    const servers = [];

    // After an update the page that is still open connects again by itself. Only without one the browser is needed.
    function showPageIfMissing() {
        if (process.env.TBI_RESTARTED !== '1') return showPage();
        console.log(`\n  TizenBrew Reimagined was updated to version ${appVersion}.\n`);
        setTimeout(() => { if (!wsClients.size) showPage(); }, 15000);
    }

    function isBusy() {
        return installInProgress || Boolean(certificateAttempt) || queue.isActive();
    }

    function releasePorts() {
        stopReconnect();
        reconnectEnabled = false;
        finalCheck.stop();
        discovery.stop();
        phoneAccess.stop();
        if (adbClient) try { adbClient._stream.destroy(); } catch (_) { }
        const closed = servers.map(server => new Promise(resolve => server.listening ? server.close(resolve) : resolve()));
        wsClients.forEach(client => client.terminate());
        servers.forEach(server => { if (server.closeAllConnections) server.closeAllConnections(); });
        return Promise.all(closed);
    }

    function describeApp() {
        const update = updateCheck.getUpdate();
        return Object.assign(updateCheck.getState(), {
            canInstall: Boolean(update && update.asset) && selfUpdate.canInstall(),
            install: selfUpdate.getState()
        });
    }

    // Without internet it is asked again every half minute, so an update shows up soon after the computer is online.
    if (!isTV && process.env.TBI_UPDATE_CHECK !== '0') {
        let known = '';
        const look = () => updateCheck.check(false).then(state => {
            const found = JSON.stringify([state.update, state.failed]);
            if (found !== known) broadcast(Events.AppInfo, describeApp(), isComputer);
            known = found;
        });
        look();
        if (process.pkg) setTimeout(() => selfUpdate.cleanUp(), 20000);
        const timer = setInterval(look, 30000);
        if (timer.unref) timer.unref();
    }

    function showPage() {
        return openBrowser(pageUrl, { platform: process.platform, spawn }).then(isOpen => {
            console.log(`\n  TizenBrew Reimagined ${appVersion}\n  ${isOpen ? 'It is now open in your browser' : 'Open this address in your browser'}: ${pageUrl}\n  Keep this window open while you use it. To stop, close it or press Ctrl+C.\n`);
        });
    }

    // The app was started a second time: its page is shown again, and the first one keeps running. Another version
    // that is still running would show its own page instead, so the user has to close it first.
    function showRunningApp(error) {
        if (isOpenedTwice) return;
        isOpenedTwice = true;
        const fail = () => {
            log('ERROR', `Could not listen on port ${uiPort}: ${error.message}`);
            console.error(`\n  Another program is using port ${uiPort}. Close it, then start TizenBrew Reimagined again.\n`);
            process.exit(1);
        };
        const read = address => request(`http://127.0.0.1:${uiPort}/__tizenbrew_reimagined/${address}`, 5000)
            .then(response => response.ok ? response.buffer() : null)
            .then(body => body ? body.toString('utf8') : '');
        read('health').then(health => {
            if (!health.startsWith('tizenbrew-reimagined-service')) return fail();
            return read('info').then(info => {
                const version = info.split('\n')[0];
                if (version === appVersion) return showPage().then(() => process.exit(0));
                log('WARNING', `Version ${version || 'unknown'} is still running, so ${appVersion} was not started.`);
                console.error(`\n  ${version ? `Version ${version}` : 'An older version'} of TizenBrew Reimagined is still running.\n  Close its window, or press Ctrl+C in it. Then start version ${appVersion} again.\n`);
                process.exit(1);
            });
        }).catch(fail);
    }

    // On a computer only its own browser needs the service. "localhost" may resolve to either loopback address.
    // On the TV the sign-in page is opened from a phone, so it listens everywhere.
    function listenLocally(handler, port, onUpgrade, onListening) {
        const hosts = process.env.TBI_HOST ? [process.env.TBI_HOST] : isTV ? [undefined] : ['127.0.0.1', '::1'];
        hosts.forEach((host, index) => {
            const server = http.createServer(handler);
            servers.push(server);
            if (onUpgrade) server.on('upgrade', onUpgrade);
            if (onListening && index === 0) server.on('listening', onListening);
            server.on('error', error => {
                if (isOpenedTwice || (opensBrowser && index === 0 && port === uiPort && error.code === 'EADDRINUSE')) return showRunningApp(error);
                log(index === 0 ? 'ERROR' : 'WARNING', `Could not listen on ${host || 'all addresses'}, port ${port}: ${error.message}`);
                if (index === 0) throw error;
            });
            if (host) server.listen(port, host);
            else server.listen(port);
        });
    }
    listenLocally(app, uiPort, (req, socket, head) => {
        wsServer.handleUpgrade(req, socket, head, ws => wsServer.emit('connection', ws, req));
    }, opensBrowser ? showPageIfMissing : undefined);

    const phoneAccess = createPhoneAccess({
        log,
        serve: app,
        upgrade: (req, socket, head) => wsServer.handleUpgrade(req, socket, head, ws => {
            phoneClients.add(ws);
            wasPhoneUsed = true;
            wsServer.emit('connection', ws, req);
        }),
        // The PIN is only for the computer.
        onUpdate: () => broadcast(Events.PhoneAccess, phoneAccess.getState(), isComputer)
    });

    function setConnectionState(status, details = {}) {
        if (connectionState.status !== status) log(status === 'ERROR' ? 'ERROR' : status === 'UNSTABLE' ? 'WARNING' : 'INFO', `Connection state changed to ${status}.`);
        connectionState = { status, ip: activeDeviceIp, attempt: 0, ...details };
        broadcast(Events.ConnectionStatus, connectionState);
    }

    function stopReconnect() {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    // The TV was set up for itself and now refuses this computer, which is not a problem to report.
    function stopExpecting() {
        if (!reconnectTimer && !reconnectEnabled) return;
        stopReconnect();
        reconnectEnabled = false;
        setConnectionState('DISCONNECTED');
    }

    function scheduleReconnect(lastError) {
        if (finalCheck.expectsDisconnect(activeDeviceIp)) {
            stopExpecting();
            return;
        }
        if (isTV || !reconnectEnabled || reconnectTimer || connectionPromise) return;
        if (reconnectAttempt >= maxReconnectAttempts) {
            const error = createInstallerError('RECONNECT_FAILED', `Reconnecting failed after ${reconnectAttempt} attempts. ${lastError ? lastError.message : ''}`);
            log('ERROR', toLogLine(error));
            setConnectionState('ERROR', { code: error.installerCode, detail: error.detail });
            reconnectEnabled = false;
            return;
        }
        reconnectAttempt += 1;
        const delay = Math.min(1000 * (2 ** (reconnectAttempt - 1)), 15000);
        setConnectionState('RECONNECTING', { attempt: reconnectAttempt, retryInMs: delay });
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            createAdbConnection(activeDeviceIp, true).then(() => {
                reconnectAttempt = 0;
                setConnectionState('CONNECTED');
            }).catch(error => scheduleReconnect(error));
        }, delay);
    }

    function checkCanConnectToDevice() {
        request('http://127.0.0.1:8001/api/v2/', 5000).then(res => res.json())
            .then(json => {
                canConnectToDevice = (json.device.developerIP === '127.0.0.1' || json.device.developerIP === '1.0.0.127') && json.device.developerMode === '1';
            }).catch(err => {
                setTimeout(checkCanConnectToDevice, 1000);
            });
    }

    isTV && checkCanConnectToDevice();

    function createAdbConnection(ip, reconnecting = false) {
        const host = ip || '127.0.0.1';
        if (connectionPromise) return connectionPromise;
        if (adbClient && isConnected && adbClient._stream && !adbClient._stream.destroyed && activeDeviceIp === host) {
            return Promise.resolve(adbClient);
        }

        setConnectionState(reconnecting ? 'RECONNECTING' : 'CONNECTING', { ip: host, attempt: reconnecting ? reconnectAttempt : 0 });
        const connecting = new Promise((resolve, reject) => {
            let settled = false;
            let connected = false;
            let timeout;
            let client;
            const finish = (error) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                if (error) reject(error);
                else resolve(client);
            };
            const onFailure = (streamError) => {
                const error = streamError && classifyConnectionError(streamError, { ip: host });
                const wasActiveClient = adbClient === client;
                if (wasActiveClient) {
                    adbClient = null;
                    isConnected = false;
                }
                if (error) log('WARNING', `ADB connection ended: ${toLogLine(error)}`);
                if (connected && wasActiveClient) {
                    if (isTV && !error) {
                        // The on-TV installer closes its own connection after each install.
                        setConnectionState('DISCONNECTED');
                        return;
                    }
                    const lost = createInstallerError('TV_CONNECTION_LOST', error ? error.detail : 'The TV closed the ADB connection.');
                    setConnectionState('DISCONNECTED', { code: lost.installerCode, detail: lost.detail });
                    scheduleReconnect(lost);
                } else if (!connected) {
                    finish(error || createInstallerError('TV_RESET', 'The TV closed the ADB connection before it was established.', { ip: host }));
                }
            };
            try {
                client = adbhost.createConnection({ host, port: adbPort });
                ignoreUnknownStreams(client);
                const stream = client._stream;
                timeout = setTimeout(() => {
                    if (client === adbClient) adbClient = null;
                    try { stream.destroy(); } catch (_) { }
                    finish(createInstallerError('TV_TIMEOUT', 'Connection to the TV timed out after 8 seconds.', { ip: host }));
                }, 8000);
                // The client's own 'connect' follows the ADB handshake. A TV with another Host PC IP accepts the
                // socket and closes it right away, so an open socket alone does not mean it is connected.
                client.once('connect', () => {
                    if (settled) return;
                    connected = true;
                    activeDeviceIp = host;
                    adbClient = client;
                    isConnected = true;
                    if (!isTV) {
                        reconnectEnabled = true;
                        requestPlatformVersion();
                        identifyTv(host);
                    }
                    finish();
                    setConnectionState('CONNECTED');
                });
                stream.on('error', onFailure);
                stream.on('close', () => onFailure());
            } catch (error) {
                finish(classifyConnectionError(error, { ip: host }));
            }
        });
        connectionPromise = connecting.then(client => {
            connectionPromise = null;
            return client;
        }, error => {
            connectionPromise = null;
            throw error;
        });
        return connectionPromise;
    }


    function sendSavedTvs() {
        describeAddressChange().then(addressChange => broadcast(Events.SavedTVs, { tvs: listSavedTvs(), addressChange }));
    }

    // The device ID stays here.
    const listSavedTvs = () => library.getTvs().map(({ id, ip, name, label, model, tizen, lastConnected }) => ({ id, ip, name, label, model, tizen, lastConnected }));

    // The TV only accepts the address it was set up for. After the router gave this computer another one it has to be told.
    async function describeAddressChange() {
        if (isTV) return null;
        const last = library.getTvs()[0];
        if (!last || !last.hostIp || isConnected && activeDeviceIp === last.ip) return null;
        const address = await localAddressFor(last.ip);
        return address && address !== last.hostIp ? { name: last.label || last.name || last.model, from: last.hostIp, to: address } : null;
    }

    function identifyTv(ip) {
        const current = { ip, tv: null };
        connectedTv = current;
        current.promise = readTvInfo(ip, tvApiPort, 3000).then(info => {
            current.tv = library.rememberTv(ip, info);
            return localAddressFor(ip);
        }).then(hostIp => {
            if (hostIp) library.updateTv(current.tv.id, { hostIp });
            sendSavedTvs();
            if (connectedTv === current && isConnected) queue.connected();
            return current.tv;
        });
    }

    // Lets the marketplace tell which apps fit the TV, also before it is connected.
    function rememberVersion(ip, version) {
        if (!connectedTv || connectedTv.ip !== ip) return;
        connectedTv.promise.then(tv => { if (tv) library.setTizen(tv.id, version); });
    }

    // adbhost throws from its socket handler, ending the process, when a packet arrives for a stream it already closed.
    function ignoreUnknownStreams(client) {
        const handlePacket = client._onPacket;
        client._onPacket = function () {
            const packet = this._packet;
            const isStreamPacket = packet.cmd === 'WRTE' || packet.cmd === 'OKAY' || packet.cmd === 'CLSE';
            if (isStreamPacket && !this._userStreams[packet.arg2]) return;
            handlePacket.call(this);
        };
    }

    function requestPlatformVersion() {
        const versionStart = 64 * 3;
        const versionEnd = 64 * 4;
        const request = {
            client: adbClient,
            ip: activeDeviceIp,
            major: platformRequest && platformRequest.ip === activeDeviceIp ? platformRequest.major : null,
            version: platformRequest && platformRequest.ip === activeDeviceIp ? platformRequest.version : null
        };
        request.promise = runCommand(adbClient, 'sysinfo:', {
            timeoutMs: 5000,
            settleAfter: output => output.length >= versionEnd ? 0 : null
        }).then(result => {
            const text = outputToText(result.output.slice(versionStart, versionEnd));
            const major = Number.parseInt(text, 10);
            // "6" alone could be a 6.5, so it is not enough to refuse an app that needs 6.5.
            const version = /^\s*(\d+(?:\.\d+)+)/.exec(text);
            if (major > 0) request.major = major;
            if (version) request.version = version[1];
            if (version) rememberVersion(request.ip, version[1]);
            return request.major;
        }).catch(() => request.major);
        platformRequest = request;
        return request.promise;
    }

    // Null when the TV does not report its version.
    async function getPlatformMajor() {
        if (isTV) return platformMajor;
        const major = platformRequest && platformRequest.client === adbClient ? await platformRequest.promise : null;
        return major || requestPlatformVersion();
    }

    // For example "6.5", or null without a connected TV or when the TV did not report it.
    async function getPlatformVersion() {
        if (isTV) return tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version');
        const current = platformRequest;
        if (!isConnected || !current || current.client !== adbClient) return null;
        await current.promise;
        return current.version;
    }

    function mkdirRecursive(targetDir) {
        if (existsSync(targetDir)) return;
        const parent = dirname(targetDir);
        if (!existsSync(parent)) {
            mkdirRecursive(parent);
        }
        mkdirSync(targetDir);
    }

    function broadcast(type, payload, isFor) {
        const event = JSON.stringify({ type, payload });
        for (const client of wsClients) {
            if ((!isFor || isFor(client)) && client.readyState === WebSocket.OPEN) client.send(event);
        }
    }

    function broadcastError(error) {
        log('ERROR', toLogLine(error));
        broadcast(Events.Error, toPayload(error));
    }

    function sendStatus(status) {
        jobState.status = `installStatus.${status}`;
        broadcast(Events.InstallationStatus, jobState.status);
    }

    // Runs one install job at a time. Its progress and outcome go to every UI, so a reloaded page can follow it.
    function runJob(details, job) {
        installInProgress = true;
        jobState = Object.assign({ id: Math.max(jobState.id + 1, Date.now()), running: true, status: 'installStatus.preparing' }, details);
        log('INFO', `Job started: ${details.kind} ${details.repo || details.marketFile || details.label || details.packageId || ''}`);
        broadcast(Events.JobState, jobState);
        sendStatus('preparing');

        const finish = (result) => {
            installInProgress = false;
            jobState.running = false;
            if (result) jobState.result = result;
            if (result && !isTV) rememberJob(jobState);
            // The TV may have lost what it knew about the certificate, for example after a reset.
            if (result && !result.ok && result.error.code === 'CERTIFICATE_INVALID' && connectedTv && connectedTv.tv) library.updateTv(connectedTv.tv.id, { profile: null });
        };
        Promise.resolve().then(job).then(output => {
            // Without output the job stopped because the user has to sign in to Samsung first.
            finish(output === null ? null : { ok: true, notice: jobState.notice });
            const isRemoval = details.kind === 'remove';
            if (output === null) {
                jobState.status = null;
                broadcast(Events.InstallPackage, { response: 2 });
            } else {
                sendStatus(isRemoval ? 'removed' : 'installed');
                broadcast(Events.InstallPackage, { response: 0, result: String(output), notice: jobState.notice });
            }
        }, error => {
            finish({ ok: false, error: toPayload(error) });
            sendStatus('failed');
            broadcastError(error);
        }).then(() => {
            broadcast(Events.JobState, jobState);
            queue.jobFinished(jobState);
        });
    }

    function rememberJob(job) {
        const tv = connectedTv && connectedTv.tv;
        library.addHistory({
            kind: job.kind,
            name: job.name || job.label || job.repo || job.marketFile || job.packageId || null,
            version: job.version || null,
            packageId: job.packageId || null,
            tv: tv ? tv.label || tv.name || tv.model : null,
            ok: job.result.ok,
            code: job.result.error ? job.result.error.code : null
        });
        broadcast(Events.AppLibrary, describeLibrary(false), isComputer);
        broadcast(Events.AppLibrary, describeLibrary(true), client => !isComputer(client));
    }

    // A phone does not have to know the folders of this computer.
    function describeLibrary(isForPhone) {
        const notes = library.getNotes();
        const listTvs = library.getTvs().map(tv => {
            const records = library.getApps(tv.id);
            return {
                id: tv.id,
                name: tv.label || tv.name || tv.model || tv.ip,
                apps: Object.keys(records).map(packageId => {
                    const { name, repo, marketFile, installedAt } = records[packageId];
                    return { packageId, name: name || packageId, repo, marketFile, installedAt };
                })
            };
        });
        return { tvs: listTvs, history: library.getHistory(), notes, listFolder: isForPhone ? null : join(dataDirectory, 'lists') };
    }

    // Written after every change, so that nobody has to think of it before a reset.
    function keepAppList(tvId) {
        const tv = library.getTvs().filter(item => item.id === tvId)[0];
        if (!tv) return;
        try { saveAppList(join(dataDirectory, 'lists'), tv, library.getApps(tvId)); }
        catch (error) { log('WARNING', `The list of apps was not saved: ${error.message}`); }
    }

    function pushToTV(targetPath, content) {
        return new Promise((resolve, reject) => {
            PushFile(adbClient, targetPath, content, error => error ? reject(error) : resolve());
        }).catch(error => { throw toInstallerError(error, 'FILE_TRANSFER_FAILED'); });
    }

    async function transferPackage(prepared) {
        const packagePath = `/home/owner/share/tmp/sdk_tools/package.${prepared.isWgt ? 'wgt' : 'tpk'}`;
        if (isTV) {
            try {
                if (!existsSync('/home/owner/share/tmp/sdk_tools')) mkdirRecursive('/home/owner/share/tmp/sdk_tools');
                writeFileSync(packagePath, prepared.buffer);
            } catch (error) {
                throw createInstallerError(error.code === 'ENOSPC' ? 'TV_STORAGE_FULL' : 'FILE_TRANSFER_FAILED', error.message);
            }
            return packagePath;
        }
        await pushToTV(packagePath, prepared.buffer);
        return packagePath;
    }

    // Lets the installer on the TV sign apps with the same certificate as this computer. Some TVs only accept files
    // in the folder for packages. The installer is on the TV by then, so a refusal only adds a notice to the result.
    async function copyCertificateToTv(prepared) {
        const configPath = `${homedir()}/share/tizenbrewInstallerConfig.json`;
        if (isTV || !prepared.isSigned || prepared.repo !== installerRepo) return;
        // A guest could send it to a device that only pretends to be a TV.
        if (wasPhoneUsed) {
            jobState.notice = 'CERTIFICATE_NOT_COPIED';
            return;
        }
        try { await pushToTV('/home/owner/share/tizenbrewInstallerConfig.json', readFileSync(configPath)); }
        catch (error) {
            log('WARNING', `The certificate was not copied to the TV: ${toLogLine(error)}`);
            jobState.notice = 'CERTIFICATE_NOT_COPIED';
        }
    }

    async function runInstallCommand(packagePath, packageId) {
        if (isTizen3 && isTV) {
            try { return await installPackage(packagePath, packageId); }
            finally {
                setValue('db/sdk/develop/ip', 'string', '127.0.0.1');
                setValue('db/sdk/develop/mode', 'int32', '1');
            }
        }
        const client = isTV ? await createAdbConnection() : adbClient;
        // Without a client installPackage would run the on-TV command on this computer.
        if (!client) throw createInstallerError('TV_CONNECTION_LOST', 'The connection to the TV was lost before the installation.');
        const result = await installPackage(packagePath, packageId, client);
        if (isTV && client._stream) {
            const stream = client._stream;
            setTimeout(() => {
                if (!stream.destroyed && !installInProgress) stream.destroy();
            }, 5000);
        }
        return result;
    }

    // Returns null when the user has to sign in to Samsung first. An unsigned package on Tizen 7+ fails with
    // certificate errors, so an unknown version never leads to an unsigned install or to removing an app.
    async function prepareSigning(removesApp) {
        const major = await getPlatformMajor();
        const config = readConfig();
        const usable = hasCertificates(config);
        if (!major && (removesApp || !usable)) {
            throw createInstallerError('TV_VERSION_UNKNOWN', 'The TV did not report its Tizen version, so nothing was changed on it.');
        }
        if (major && major < 7) return { certificates: null };
        if (!usable) return null;
        // The certificate names the TVs it is for. Certificates of earlier versions do not tell, so the TV decides.
        if (!isTV && Array.isArray(config.duids)) {
            const duid = await readDuid();
            if (duid && config.duids.indexOf(duid) === -1) {
                log('INFO', 'The certificate is not for this TV yet, so a new sign-in is needed.');
                return null;
            }
            await sendProfile(config);
        }
        return {
            certificates: {
                authorCert: decodeBase64(config.authorCert).toString('binary'),
                distributorCert: decodeBase64(config.distributorCert).toString('binary'),
                password: config.password
            }
        };
    }

    async function readDuid() {
        const tv = connectedTv && await connectedTv.promise;
        if (tv && tv.duid) return tv.duid;
        const duid = await getDuid(adbClient, false).catch(() => null);
        if (tv && duid) library.updateTv(tv.id, { duid });
        return duid;
    }

    // Every TV has to know the certificate before it accepts an app that is signed with it.
    async function sendProfile(config) {
        const tv = connectedTv && await connectedTv.promise;
        if (!tv || typeof config.profile !== 'string') return;
        const profile = createHash('sha256').update(config.profile).digest('hex').slice(0, 16);
        if (tv.profile === profile) return;
        await pushToTV('/home/owner/share/tmp/sdk_tools/device-profile.xml', Buffer.from(config.profile, 'utf8'));
        library.updateTv(tv.id, { profile });
    }

    async function preparePackage(source, signing) {
        const pkg = await parsePackage(source.buffer);
        jobState.packageId = pkg.packageId;
        jobState.name = pkg.name || undefined;
        jobState.version = pkg.version || undefined;
        let buffer = source.buffer;
        if (signing.certificates) {
            sendStatus('resigning');
            try { buffer = await resignPackage(signing.certificates, source.buffer); }
            catch (error) { throw toInstallerError(error, 'SIGNING_FAILED', { packageId: pkg.packageId }); }
        }
        sendStatus('parsing');
        return { source, buffer, repo: source.repo, packageId: pkg.packageId, name: pkg.name, version: pkg.version, isWgt: pkg.isWgt, isSigned: Boolean(signing.certificates) };
    }

    // The author certificate is reused when the user signs in again. If the TV refuses a package because of that
    // certificate, the next sign-in has to create a new one.
    function rememberCertificateResult(accepted) {
        const config = readConfig();
        if (!config.authorReused) return;
        config.authorReused = false;
        if (!accepted) config.authorRejected = true;
        try { writeConfig(config); }
        catch (error) { log('WARNING', `Could not save the certificate state: ${error.message}`); }
    }

    function describeFailure(error, prepared) {
        const context = { packageId: prepared.packageId };
        if (prepared.repo) context.repo = prepared.repo;
        const failure = toInstallerError(error, 'INSTALL_FAILED', context);
        if (failure.installerCode === 'CERTIFICATE_INVALID' && prepared.isSigned) rememberCertificateResult(false);
        if (failure.installerCode === 'AUTHOR_CERT_MISMATCH') {
            mismatchedInstall = {
                packageId: prepared.packageId,
                source: prepared.source,
                ip: activeDeviceIp,
                removed: false,
                removalUnclear: false
            };
        }
        return failure;
    }

    async function completeInstall(prepared) {
        if (prepared.isSigned) rememberCertificateResult(true);
        if (mismatchedInstall && mismatchedInstall.packageId === prepared.packageId) mismatchedInstall = null;
        log('INFO', `Package ${prepared.packageId} was installed.`);
        await copyCertificateToTv(prepared);
        if (isTV) return;
        await recordInstall(prepared);
        if (prepared.packageId === tizenBrewPackageId && activeDeviceIp) finalCheck.start(activeDeviceIp);
    }

    async function recordInstall(prepared) {
        const { source } = prepared;
        const tv = connectedTv && connectedTv.ip === activeDeviceIp ? await connectedTv.promise : null;
        if (!tv) return;
        versions.add({
            packageId: prepared.packageId, name: prepared.name || source.label || null, version: prepared.version,
            repo: source.repo, tag: source.tag, marketFile: source.marketFile
        }, source.buffer);
        library.recordApp(tv.id, {
            packageId: prepared.packageId,
            name: prepared.name || source.label || null,
            version: prepared.version,
            repo: source.repo,
            tag: source.tag,
            marketFile: source.marketFile,
            // Tells whether a file of this computer is also in the marketplace, and whether that one is newer.
            sha256: source.sha256 || (source.repo ? undefined : createHash('sha256').update(source.buffer).digest('hex'))
        });
        keepAppList(tv.id);
    }

    // The newest release of a repository, or null. GitHub only answers 60 requests per hour.
    async function getLatestTag(repo) {
        const key = repo.toLowerCase();
        const known = releases.get(key);
        if (known && Date.now() - known.time < 30 * 60 * 1000) return known.release;
        let release = null;
        try {
            const latest = await fetchLatestRelease(repo);
            if (latest && typeof latest.tag_name === 'string') release = { tag: latest.tag_name.slice(0, 60) };
        } catch (error) {
            log('WARNING', `The newest version of ${repo} is unknown: ${toLogLine(error)}`);
        }
        releases.set(key, { time: Date.now(), release });
        return release;
    }

    async function listMyApps() {
        const client = adbClient;
        const tv = await connectedTv.promise;
        const records = library.getApps(tv.id);
        const attempt = (promise, description) => promise.catch(error => {
            log('WARNING', `${description}: ${toLogLine(toInstallerError(error))}`);
            return null;
        });
        const [listed, catalog] = await Promise.all([
            attempt(readAppList(client), 'The apps on the TV could not be listed'),
            attempt(within(market.listPackages(), 6000, 'The catalog takes too long.'), 'The catalog is not available for the list of apps')
        ]);
        const known = {};
        const describe = () => describeApps(listed, records, catalog || [], known);
        const repos = describe().map(item => item.repo).filter((repo, index, all) => repo && all.indexOf(repo) === index).slice(0, 15);
        await Promise.all(repos.map(repo => attempt(within(getLatestTag(repo), 6000, 'GitHub takes too long.'), `The newest version of ${repo} is not known yet`)
            .then(release => { if (release) known[repo.toLowerCase()] = release; })));
        const apps = describe();
        if (client !== adbClient) throw createInstallerError('TV_NOT_CONNECTED', 'The TV was disconnected in the meantime.');
        managedApps = { tvId: tv.id, ids: apps.filter(item => item.isRemovable).map(item => item.packageId) };
        const notes = library.getNotes();
        apps.forEach(item => { if (notes[item.packageId]) item.note = notes[item.packageId]; });
        // Installed from here and gone now: removed on the TV itself, or by an update of its system.
        const missing = !listed ? [] : Object.keys(records).filter(id => !apps.some(item => item.packageId === id)).map(id => ({
            packageId: id, name: records[id].name || id, repo: records[id].repo, marketFile: records[id].marketFile
        }));
        return { apps, missing, isFromTv: Boolean(listed), updatesKnown: Boolean(catalog) && repos.every(repo => known[repo.toLowerCase()]), tvId: tv.id };
    }

    async function removeApp(packageId, tvId) {
        sendStatus('uninstalling');
        try { await uninstallPackage(packageId, adbClient); }
        catch (error) { throw toInstallerError(error, 'UNINSTALL_FAILED', { packageId }); }
        library.removeApp(tvId, packageId);
        keepAppList(tvId);
        if (mismatchedInstall && mismatchedInstall.packageId === packageId) mismatchedInstall = null;
        log('INFO', `Package ${packageId} was removed.`);
        return 'removed';
    }

    // The address is the one that the TV can reach this computer at.
    async function describeGameHost() {
        const [host, network] = await Promise.all([findGameHost({ request, port: gameHostPort, toText }), getNetwork()]);
        const address = isConnected && activeDeviceIp ? await localAddressFor(activeDeviceIp) : null;
        return Object.assign(host, { address: address && address !== '127.0.0.1' ? address : network.recommended });
    }

    function describeCertificate() {
        const config = readConfig();
        const isPresent = hasCertificates(config);
        return { isPresent, validUntil: isPresent ? readExpiry(config) : null, backedUpAt: isPresent ? library.getBackedUpAt() : null };
    }

    async function handleBackup(payload) {
        if (payload.action === 'export') {
            const content = await createBackup(readConfig(), payload.password);
            library.setBackedUpAt(new Date().toISOString());
            log('INFO', 'A backup of the certificates was created.');
            return { file: { name: `TizenBrew-certificate-${new Date().toISOString().slice(0, 10)}.tbcert`, content } };
        }
        if (payload.action !== 'import') return {};
        const imported = await openBackup(payload.content, payload.password);
        // Checked last: an install may have started while the file was being decrypted.
        if (installInProgress || certificateAttempt) {
            const busy = new Error('The certificates are in use.');
            busy.backupCode = 'BUSY';
            throw busy;
        }
        if (backupConfig()) log('INFO', 'The previous certificates were backed up.');
        // The TVs and the profile belong to the certificate that was here before.
        writeConfig(Object.assign(readConfig(), { duids: undefined, profile: undefined }, imported));
        library.setBackedUpAt(new Date().toISOString());
        log('INFO', 'The certificates were restored from a backup.');
        return {};
    }

    async function describeSystem() {
        const network = await getNetwork();
        const read = getValue => { try { return getValue(); } catch (_) { return ''; } };
        const tv = connectedTv && connectedTv.tv;
        return buildDiagnostics({
            version: appVersion,
            system: `${process.platform} ${systemRelease()} ${process.arch}, Node ${process.version}`,
            date: new Date().toISOString(),
            connection: connectionState,
            tvModel: tv && tv.model,
            tizenVersion: platformRequest && platformRequest.version,
            hasCertificate: hasCertificates(readConfig()),
            network: network.adapters.map(adapter => ({ address: adapter.address, kind: adapter.kind, isRecommended: adapter.address === network.recommended })),
            lastJob: jobState.kind ? jobState : null,
            log: read(() => readFileSync(logFile, 'utf8').slice(-200000))
        }, { home: homedir(), name: read(() => userInfo().username), host: read(hostname) });
    }

    const checkTvConnection = ip => checkConnection(ip, {
        getNetwork, localAddressFor,
        readInfo: address => readTvInfo(address, tvApiPort, 3000),
        isPortOpen: address => isPortOpen(address, adbPort, 2000),
        isConnected: address => isConnected && activeDeviceIp === address
    });

    // For an issue on GitHub, which everybody can read.
    async function describeForIssue() {
        const read = getValue => { try { return getValue(); } catch (_) { return ''; } };
        const tvs = library.getTvs();
        const tv = connectedTv && connectedTv.tv || tvs[0] || null;
        const ip = tv && tv.ip || activeDeviceIp;
        const [network, info, check] = await Promise.all([
            getNetwork(), ip ? readTvInfo(ip, tvApiPort, 3000) : null, ip ? checkTvConnection(ip).catch(() => null) : null
        ]);
        const { validUntil } = describeCertificate();
        return buildReport({
            version: appVersion, platform: process.platform, release: systemRelease(), arch: process.arch,
            tv, info, check, connection: connectionState, network: network.adapters.map(({ kind, address }) => ({ kind, isRecommended: address === network.recommended })),
            tizenVersion: platformRequest && platformRequest.version, hasCertificate: hasCertificates(readConfig()), validUntil,
            lastJob: jobState.kind ? jobState : null, log: read(() => readFileSync(logFile, 'utf8').slice(-20000))
        }, {
            home: homedir(), name: read(() => userInfo().username), host: read(hostname),
            secrets: tvs.reduce((list, item) => list.concat(item.label, item.name, item.duid, item.id), [info && info.name, info && info.ssid])
        });
    }

    // What an app may use on the TV is written in its package, so the package has to be downloaded first.
    async function describePermissions(marketFile) {
        const target = await market.resolveFile(marketFile);
        const key = `${target.file}:${target.sha256}`;
        if (!permissions.has(key)) {
            const pkg = await parsePackage(await market.download(target.file));
            permissions.set(key, { marketFile, packageId: pkg.packageId, version: pkg.version, privileges: pkg.privileges });
        }
        return permissions.get(key);
    }

    // The packages kept on this computer, and the releases of an app from GitHub.
    async function describeVersions(packageId) {
        const tv = connectedTv && connectedTv.tv;
        const record = tv && library.getApps(tv.id)[packageId];
        const kept = versions.list(packageId).map(({ sha256, version, tag, savedAt, size }) => ({ sha256, version: version || tag || null, savedAt, size, isCurrent: Boolean(record) && record.sha256 === sha256 }));
        const repo = record && record.repo || OWN_APPS[packageId] && OWN_APPS[packageId].repo;
        if (!repo) return { packageId, kept, releases: [], repo: null };
        const list = await fetchReleases(repo).catch(error => {
            log('WARNING', `The versions of ${repo} are unknown: ${toLogLine(error)}`);
            return null;
        });
        const known = (Array.isArray(list) ? list : []).filter(release => release && typeof release.tag_name === 'string' && !release.draft && findPackageAsset(release))
            .map(release => ({ tag: release.tag_name.slice(0, 60), date: typeof release.published_at === 'string' ? release.published_at : null, isBeta: Boolean(release.prerelease), isCurrent: Boolean(record) && record.tag === release.tag_name }));
        return { packageId, kept, releases: known, repo, failed: !list };
    }

    function installVersion(payload) {
        const { packageId, sha256, tag } = payload;
        const stored = typeof sha256 === 'string' ? versions.load(packageId, sha256) : null;
        if (stored) {
            const { name, version, repo, tag: storedTag, marketFile } = stored.entry;
            runJob({ kind: 'install', packageId, label: name || packageId, version }, () => installFrom(() => ({ buffer: stored.buffer, label: name, repo, tag: storedTag, marketFile, sha256 })));
            return;
        }
        const tv = connectedTv && connectedTv.tv;
        const record = tv && library.getApps(tv.id)[packageId];
        const repo = record && record.repo || OWN_APPS[packageId] && OWN_APPS[packageId].repo;
        if (!repo || typeof tag !== 'string' || !tag) throw createInstallerError('PACKAGE_INVALID', 'This version is no longer available.');
        runJob({ kind: 'install', repo, packageId, version: tag.slice(0, 60) }, () => installFrom(() => loadPackage(repo, tag.slice(0, 100))));
    }

    const findPackageAsset = release => (Array.isArray(release && release.assets) ? release.assets : []).find(asset => asset && typeof asset.name === 'string' && /\.(?:wgt|tpk)$/.test(asset.name));

    async function loadPackage(source, tag) {
        if (typeof source !== 'string' || !source) throw createInstallerError('PACKAGE_INVALID', 'No package or repository was selected.');
        if (!repoPattern.test(source)) {
            try { return { buffer: readFileSync(source), label: basename(source) }; }
            catch (error) { throw createInstallerError('PACKAGE_INVALID', `The file could not be read (${error.code || 'unknown reason'}).`); }
        }
        sendStatus('fetching');
        const release = await (tag ? fetchRelease(source, tag) : fetchLatestRelease(source));
        const asset = findPackageAsset(release);
        if (!asset || !asset.browser_download_url) throw createInstallerError('GITHUB_NO_PACKAGE', 'The release has no WGT or TPK package.', { repo: source });
        try {
            const response = await request(asset.browser_download_url, 60000);
            if (!response.ok) throw createInstallerError('DOWNLOAD_FAILED', `Package download failed with HTTP ${response.status}.`, { httpStatus: response.status });
            const buffer = await response.buffer();
            // GitHub tells the hash of the file since 2025, but not for older releases.
            const digest = /^sha256:([0-9a-f]{64})$/.exec(asset.digest || '');
            if (digest && createHash('sha256').update(buffer).digest('hex') !== digest[1]) {
                throw createInstallerError('DOWNLOAD_FAILED', `${asset.name} is not the file that GitHub describes.`);
            }
            return { buffer, repo: source, tag: typeof release.tag_name === 'string' ? release.tag_name.slice(0, 60) : undefined };
        } catch (error) {
            throw classifyDownloadError(error, { repo: source });
        }
    }

    // Only the name of a file in the signed catalog comes from the UI, never an address.
    async function installFromMarket(marketFile) {
        const target = await market.resolveFile(marketFile);
        jobState.label = target.label;
        broadcast(Events.JobState, jobState);
        const tvVersion = await getPlatformVersion();
        if (market.isTooNew(target.requiredVersion, tvVersion)) {
            throw createInstallerError('TV_VERSION_UNSUPPORTED', `The app needs Tizen ${target.requiredVersion}, the TV has ${tvVersion}.`, { marketFile: target.file });
        }
        return installFrom(async () => {
            sendStatus('fetching');
            return { buffer: await market.download(target.file), label: target.label, marketFile: target.file, sha256: target.sha256 };
        });
    }

    function startRepository(repo, queued) {
        runJob({ kind: 'install', repo, queued }, async () => {
            const known = bundle.apps.filter(app => app.repo.toLowerCase() === repo.toLowerCase())[0];
            const tvVersion = known && await getPlatformVersion();
            if (known && market.isTooNew(known.requiredVersion, tvVersion)) {
                throw createInstallerError('TV_VERSION_UNSUPPORTED', `The app needs Tizen ${known.requiredVersion}, the TV has ${tvVersion}.`, { repo });
            }
            return installFrom(() => loadPackage(repo));
        });
    }

    function startUpload(uploadId, queued) {
        const file = uploads.get(uploadId);
        runJob({ kind: 'install', uploadId, label: file ? file.label : undefined, queued }, () => installFrom(() => {
            if (!file) throw createInstallerError('PACKAGE_INVALID', 'The chosen file is no longer available. Choose it again.');
            return { buffer: file.buffer, label: file.label, uploadId };
        }));
    }

    async function installFrom(load) {
        const signing = await prepareSigning(false);
        if (!signing) return null;
        const prepared = await preparePackage(await load(), signing);
        try {
            sendStatus('installing');
            const output = await runInstallCommand(await transferPackage(prepared), prepared.packageId);
            await completeInstall(prepared);
            return output;
        } catch (error) {
            throw describeFailure(error, prepared);
        }
    }

    async function removeInstalledApp(target) {
        sendStatus('uninstalling');
        try {
            const client = isTV ? await createAdbConnection() : adbClient;
            await uninstallPackage(target.packageId, client);
        } catch (error) {
            const failure = toInstallerError(error, 'UNINSTALL_FAILED', { packageId: target.packageId });
            // After an attempt with an unknown outcome the app may already be gone, which also makes the TV report a
            // failure. The install that follows tells which one it is.
            if (failure.installerCode !== 'UNINSTALL_FAILED' || failure.isTimeout) target.removalUnclear = true;
            else if (target.removalUnclear) return;
            throw failure;
        }
        target.removed = true;
        log('INFO', `The uninstall command for ${target.packageId} finished.`);
    }

    // The old app is only removed once the signed replacement is on the TV. If something fails after that, the
    // target is kept and the same request continues with the install.
    async function uninstallAndReinstall(target) {
        try {
            const signing = await prepareSigning(!target.removed);
            if (!signing) return null;
            const prepared = await preparePackage(target.source, signing);
            try {
                // Repeated on every attempt, because a TV restart clears its temporary files.
                const packagePath = await transferPackage(prepared);
                if (!target.removed) await removeInstalledApp(target);
                sendStatus('installing');
                const output = await runInstallCommand(packagePath, prepared.packageId);
                await completeInstall(prepared);
                return output;
            } catch (error) {
                throw describeFailure(error, prepared);
            }
        } catch (error) {
            const failure = toInstallerError(error, 'UNKNOWN', { packageId: target.packageId });
            // A new mismatch proves that the old app is still there.
            if (target.removed && failure.installerCode !== 'AUTHOR_CERT_MISMATCH') failure.context.removed = true;
            throw failure;
        }
    }

    function changeTv(ip) {
        stopReconnect();
        reconnectEnabled = false;
        reconnectAttempt = 0;
        if (adbClient && activeDeviceIp !== ip) {
            const previousClient = adbClient;
            adbClient = null;
            isConnected = false;
            try { previousClient._stream.destroy(); } catch (_) { }
        }
        activeDeviceIp = ip;
        return createAdbConnection(ip).then(() => { reconnectEnabled = !isTV; });
    }

    // A new certificate is made for the connected TV, which has to stay the same until then.
    const waitForCertificate = () => !certificateAttempt ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, 500)).then(waitForCertificate);

    // For the queue. It goes on once the TV said who it is.
    function switchToTv(id) {
        const tv = library.getTvs().filter(item => item.id === id)[0];
        if (!tv) return Promise.reject(createInstallerError('TV_NOT_CONNECTED', 'This TV is not in the list any more.'));
        return waitForCertificate().then(() => changeTv(tv.ip)).then(() => connectedTv.promise).then(found => {
            if (found.id !== id) throw createInstallerError('TV_NOT_CONNECTED', 'Another TV answered at this address.');
        }).catch(error => {
            const failure = classifyConnectionError(error, { ip: tv.ip });
            log('WARNING', `The next TV could not be connected: ${toLogLine(failure)}`);
            if (!isConnected) setConnectionState('ERROR', { code: failure.installerCode, detail: failure.detail });
            throw failure;
        });
    }

    // What a phone may ask for. Certificates, reports, files of this computer and updates stay with the computer.
    const phoneEvents = [
        Events.InstallPackage, Events.InstallFile, Events.ConnectToTV, Events.UninstallPackage, Events.MarketCatalog, Events.DiscoverTVs, Events.MyApps,
        Events.RemoveApp, Events.InstallQueue, Events.AppInfo, Events.ConnectionCheck, Events.AppPermissions, Events.AppLibrary, Events.AppVersions
    ];
    function isForPhones(type, payload) {
        if (phoneEvents.indexOf(type) === -1) return false;
        if (type === Events.InstallPackage && payload && payload.url !== undefined) return repoPattern.test(String(payload.url));
        return !(type === Events.AppInfo && payload && payload.action);
    }

    wsServer.on('connection', (ws) => {
        const wsConn = new Connection(ws);
        const isPhone = phoneClients.has(ws);
        wsClients.add(ws);
        wsConn.send(wsConn.Event(Events.ConnectionStatus, connectionState));
        wsConn.send(wsConn.Event(Events.JobState, jobState));
        if (!isTV) {
            describeAddressChange().then(addressChange => wsConn.send(wsConn.Event(Events.SavedTVs, { tvs: listSavedTvs(), addressChange })));
            if (!isPhone) wsConn.send(wsConn.Event(Events.PhoneAccess, phoneAccess.getState()));
            wsConn.send(wsConn.Event(Events.InstallQueue, queue.getState()));
            wsConn.send(wsConn.Event(Events.FinalCheck, finalCheck.getState()));
        }
        ws.on('error', error => log('WARNING', `UI connection error: ${error.message}`));
        ws.on('close', () => {
            wsClients.delete(ws);
            uploads.forgetOwner(ws);
            setDiscovery(false);
        });
        ws.on('message', (message) => {
            let msg;
            try {
                msg = JSON.parse(message)
            } catch (e) {
                return sendError(createInstallerError('UNKNOWN', 'The service received a message that is not valid JSON.'));
            }
            try { handleMessage(msg || {}); }
            catch (error) { sendError(error); }
        });

        function setDiscovery(active, lastIp) {
            if (active) {
                discoveryClients.add(wsConn);
                discovery.start(lastIp);
                wsConn.send(wsConn.Event(Events.DiscoverTVs, discovery.getState()));
            } else if (discoveryClients.delete(wsConn) && !discoveryClients.size) discovery.stop();
        }

        function sendError(error) {
            log('ERROR', toLogLine(error));
            wsConn.send(wsConn.Event(Events.Error, toPayload(error)));
        }

        function sendConnectFailure(error) {
            log('WARNING', toLogLine(error));
            wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false, error: toPayload(error) }));
        }

        // Refusals concern only the UI that asked.
        function canStartJob() {
            if (installInProgress) {
                sendError(createInstallerError('INSTALL_IN_PROGRESS', 'An installation is already in progress.'));
                return false;
            }
            if (!isTizen3 && isTV && !canConnectToDevice) {
                sendError(canConnectToDevice === null
                    ? createInstallerError('TV_NOT_CONNECTED', 'The TV has not reported its developer mode settings yet.')
                    : createInstallerError('DEBUGGING_NOT_ENABLED', 'Developer mode is off or its Host PC IP is not 127.0.0.1.'));
                return false;
            }
            if (!isTV && (!adbClient || !isConnected)) {
                sendConnectFailure(createInstallerError('TV_NOT_CONNECTED', 'There is no connection to the TV.'));
                return false;
            }
            return true;
        }

        function requestReinstall(payload) {
            const packageId = payload && payload.packageId;
            const target = mismatchedInstall;
            const context = isValidPackageId(packageId) ? { packageId } : {};
            if (!context.packageId || payload.reinstall !== true || !target || target.packageId !== packageId || target.ip !== activeDeviceIp) {
                sendError(createInstallerError('UNINSTALL_FAILED', 'Only the app whose last installation was refused because of its author certificate can be uninstalled.', context));
                return;
            }
            if (isTV && packageId === ownPackageId) {
                sendError(createInstallerError('UNINSTALL_FAILED', 'The installer cannot uninstall itself while it is running.', context));
                return;
            }
            if (!canStartJob()) return;
            const { repo, label, marketFile, uploadId } = target.source;
            runJob({ kind: 'reinstall', repo, label, marketFile, uploadId, packageId }, () => uninstallAndReinstall(target));
        }

        function connectToTV(ip) {
            const fail = (error) => {
                // A rejected request leaves a working connection as it was.
                if (!isConnected && !connectionPromise) setConnectionState('ERROR', { code: error.installerCode, detail: error.detail });
                sendConnectFailure(error);
            };
            const isHostname = /[A-Za-z]/.test(ip) && /^[A-Za-z0-9.-]+$/.test(ip);
            if (!isIP(ip) && !isHostname) return fail(createInstallerError('IP_INVALID', ip ? `"${ip.slice(0, 100)}" is not a valid IP address.` : 'No IP address was entered.'));
            if (connectionPromise) return fail(createInstallerError('CONNECT_IN_PROGRESS', 'A TV connection attempt is already in progress.', { ip }));
            if (installInProgress && activeDeviceIp !== ip) return fail(createInstallerError('INSTALL_IN_PROGRESS', 'The TV cannot be changed during an installation.', { ip }));

            if (certificateAttempt && activeDeviceIp !== ip) return fail(createInstallerError('INSTALL_IN_PROGRESS', 'The TV cannot be changed while its certificate is being created.', { ip }));

            changeTv(ip).then(() => {
                wsConn.send(wsConn.Event(Events.ConnectToTV, { success: true }));
            }).catch(error => fail(classifyConnectionError(error, { ip })));
        }

        // The functions that only exist on a computer. Returns false for every other message.
        function handleDesktopMessage(type, payload) {
            const reply = data => wsConn.send(wsConn.Event(type, data));
            switch (type) {
                case Events.CertificateBackup: {
                    const { action } = payload;
                    handleBackup(payload).then(
                        result => reply(Object.assign({ action, ok: true, certificate: describeCertificate() }, result)),
                        error => {
                            log('WARNING', `Certificate ${action === 'import' ? 'import' : 'backup'} failed: ${redact(error.message)}`);
                            reply({ action, ok: false, error: error.backupCode || 'UNKNOWN', certificate: describeCertificate() });
                        }
                    );
                    return true;
                }
                case Events.MyApps: {
                    if (!adbClient || !isConnected || !connectedTv) reply({ error: { code: 'TV_NOT_CONNECTED' } });
                    // The TV handles one of its app commands at a time.
                    else if (installInProgress) reply({ error: { code: 'INSTALL_IN_PROGRESS' } });
                    else listMyApps().then(reply, error => reply({ error: toPayload(toInstallerError(error)) }));
                    return true;
                }
                case Events.RemoveApp: {
                    const { packageId } = payload;
                    const isListed = isValidPackageId(packageId) && managedApps.ids.indexOf(packageId) !== -1
                        && connectedTv && connectedTv.tv && connectedTv.tv.id === managedApps.tvId;
                    if (!isListed) {
                        sendError(createInstallerError('UNINSTALL_FAILED', 'Only apps from the list of this TV can be removed.', isValidPackageId(packageId) ? { packageId } : {}));
                        return true;
                    }
                    if (!canStartJob()) return true;
                    const label = typeof payload.label === 'string' ? payload.label.slice(0, 120) : undefined;
                    runJob({ kind: 'remove', packageId, label }, () => removeApp(packageId, managedApps.tvId));
                    return true;
                }
                case Events.InstallQueue: {
                    // Every file has its own message. Then all of them are added together.
                    if (payload.action === 'upload') {
                        const label = typeof payload.label === 'string' ? payload.label.slice(0, 160) : '';
                        const isAccepted = typeof payload.data === 'string' && uploads.add(payload.id, { buffer: decodeBase64(payload.data), label }, ws);
                        if (!isAccepted) log('WARNING', 'A chosen file was not accepted for the install queue.');
                    } else if (payload.action === 'add') {
                        const wanted = Array.isArray(payload.tvs) ? payload.tvs : [];
                        queue.add(payload.files, library.getTvs().filter(tv => wanted.indexOf(tv.id) !== -1).map(tv => ({ id: tv.id, name: tv.label || tv.name || tv.model || tv.ip })));
                    }
                    else if (payload.action === 'resume') queue.resume();
                    else if (payload.action === 'remove') queue.remove(Number(payload.id));
                    else if (payload.action === 'clear') queue.remove();
                    return true;
                }
                case Events.FinalCheck: {
                    const last = library.getTvs()[0];
                    const ip = isConnected ? activeDeviceIp : last && last.ip;
                    if (!payload.active) finalCheck.stop();
                    else if (ip) finalCheck.start(ip);
                    else sendError(createInstallerError('TV_NOT_CONNECTED', 'No TV was connected yet.'));
                    return true;
                }
                case Events.SavedTVs: {
                    if (payload.action === 'rename') library.renameTv(payload.id, payload.label);
                    else if (payload.action === 'forget') library.forgetTv(payload.id);
                    sendSavedTvs();
                    return true;
                }
                case Events.Diagnostics: {
                    const describe = payload.action === 'report' ? describeForIssue().then(report => ({ report })) : describeSystem().then(text => ({ text }));
                    describe.then(reply, error => reply({ error: toPayload(toInstallerError(error)) }));
                    return true;
                }
                case Events.AppInfo: {
                    if (isPhone) {
                        reply({ version: appVersion, isPhone: true, update: null, canInstall: false, install: { phase: 'idle' } });
                        return true;
                    }
                    if (payload.action === 'install') {
                        if (!selfUpdate.start()) reply(describeApp());
                        return true;
                    }
                    reply(describeApp());
                    updateCheck.check(Boolean(payload.force)).then(() => reply(describeApp()));
                    return true;
                }
                case Events.ConnectionCheck: {
                    const last = library.getTvs()[0];
                    const ip = typeof payload.ip === 'string' && isIP(payload.ip.trim()) ? payload.ip.trim() : activeDeviceIp || last && last.ip || null;
                    checkTvConnection(ip).then(reply, error => reply({ error: toPayload(toInstallerError(error)) }));
                    return true;
                }
                case Events.OpenedList: {
                    let text = null;
                    try {
                        if (openedListFile && statSync(openedListFile).size <= 1024 * 1024) text = readFileSync(openedListFile, 'utf8');
                        if (openedListFile) unlinkSync(openedListFile);
                    } catch (_) { }
                    reply({ text });
                    return true;
                }
                case Events.AppPermissions: {
                    const marketFile = String(payload.marketFile).slice(0, 200);
                    describePermissions(marketFile).then(reply, error => reply({ marketFile, error: toPayload(toInstallerError(error)) }));
                    return true;
                }
                case Events.AppLibrary: {
                    if (payload.action === 'note' && isValidPackageId(payload.packageId)) library.setNote(payload.packageId, payload.text);
                    else if (payload.action === 'clear-history') library.clearHistory();
                    // The user removed these apps on the TV on purpose.
                    else if (payload.action === 'forget-missing' && connectedTv && connectedTv.tv && Array.isArray(payload.packageIds)) {
                        payload.packageIds.filter(isValidPackageId).slice(0, 500).forEach(id => library.removeApp(connectedTv.tv.id, id));
                        keepAppList(connectedTv.tv.id);
                    }
                    reply(describeLibrary(isPhone));
                    return true;
                }
                case Events.AppVersions: {
                    const { packageId } = payload;
                    if (!isValidPackageId(packageId)) reply({ packageId, error: { code: 'PACKAGE_INVALID' } });
                    else if (payload.action !== 'install') describeVersions(packageId).then(reply, error => reply({ packageId, error: toPayload(toInstallerError(error)) }));
                    else if (canStartJob()) installVersion(payload);
                    return true;
                }
                case Events.PhoneAccess: {
                    if (!payload.active) phoneAccess.stop();
                    else {
                        const texts = {};
                        ['lang', 'title', 'text', 'wrong', 'button'].forEach(key => { texts[key] = typeof (payload.texts || {})[key] === 'string' ? payload.texts[key].slice(0, 300) : ''; });
                        getNetwork().then(network => phoneAccess.start(process.env.TBI_PHONE_HOST || network.recommended, phonePort, texts));
                    }
                    return true;
                }
                case Events.GameHost: {
                    describeGameHost().then(reply, error => reply({ error: toPayload(toInstallerError(error)) }));
                    return true;
                }
                default: return false;
            }
        }

        function handleMessage(msg) {
            const { type, payload } = msg;
            if (isPhone && !isForPhones(type, payload)) {
                sendError(createInstallerError('UNKNOWN', 'This is only possible on the computer.'));
                return;
            }
            if (!isTV && handleDesktopMessage(type, payload && typeof payload === 'object' ? payload : {})) return;

            switch (type) {
                case Events.InstallPackage: {
                    if (!canStartJob()) break;
                    if (payload && payload.marketFile !== undefined) {
                        const marketFile = String(payload.marketFile).slice(0, 200);
                        runJob({ kind: 'install', marketFile }, () => installFromMarket(marketFile));
                        break;
                    }
                    if (!isTV && payload && uploads.isUpload(payload.uploadId)) {
                        startUpload(payload.uploadId, false);
                        break;
                    }
                    const source = payload && payload.url;
                    if (typeof source === 'string' && repoPattern.test(source)) {
                        startRepository(source, false);
                        break;
                    }
                    runJob({ kind: 'install', label: typeof source === 'string' ? basename(source) : undefined }, () => installFrom(() => loadPackage(source)));
                    break;
                }

                case Events.NavigateDirectory: {
                    let directory;
                    try { directory = readdirSync(payload); }
                    catch (error) {
                        sendError(createInstallerError('UNKNOWN', `The folder could not be opened: ${error.message}`));
                        break;
                    }
                    const metadata = [{
                        name: 'Go up one directory',
                        path: payload !== '/media' ? join(payload, '..') : '/media',
                        isDirectory: true
                    }];
                    for (const file of directory) {
                        const filePath = join(payload, file);
                        try {
                            const stats = statSync(filePath);
                            metadata.push({
                                name: file,
                                path: filePath,
                                isDirectory: stats.isDirectory()
                            });
                        } catch (e) { }
                    }
                    wsConn.send(wsConn.Event(Events.NavigateDirectory, metadata));
                    break;
                }
                case Events.InstallFile: {
                    if (!canStartJob()) break;
                    const file = payload && typeof payload === 'object' ? payload : { data: payload };
                    const label = typeof file.label === 'string' && file.label ? file.label.slice(0, 200) : undefined;
                    runJob({ kind: 'install', label }, () => installFrom(() => {
                        if (typeof file.data !== 'string' || !file.data) throw createInstallerError('PACKAGE_INVALID', 'The selected file is empty.');
                        return { buffer: decodeBase64(file.data), label };
                    }));
                    break;
                }
                case Events.DiscoverTVs: {
                    if (!isTV) setDiscovery(Boolean(payload && payload.active), payload && payload.lastIp);
                    break;
                }
                case Events.MarketCatalog: {
                    const reply = data => wsConn.send(wsConn.Event(Events.MarketCatalog, data));
                    // Without a connection the apps are compared with the TV that was connected last.
                    const last = !isTV && !isConnected ? library.getTvs()[0] : null;
                    (last && last.tizen ? Promise.resolve(last.tizen) : getPlatformVersion())
                        .then(tvVersion => market.getCatalog({ refresh: Boolean(payload && payload.refresh), tvVersion }))
                        .then(reply, error => {
                            log('WARNING', toLogLine(error));
                            reply({ error: toPayload(error) });
                        });
                    break;
                }
                case Events.UninstallPackage: {
                    requestReinstall(payload);
                    break;
                }
                case Events.DeleteConfiguration: {
                    if (backupConfig()) log('INFO', 'The previous certificates were backed up.');
                    const config = readConfig();
                    config.authorCert = null;
                    config.distributorCert = null;
                    config.password = null;
                    config.authorReused = false;
                    config.authorRejected = false;
                    delete config.duids;
                    delete config.profile;
                    writeConfig(config);
                    wsConn.send(wsConn.Event(Events.DeleteConfiguration, null));
                    break;
                }
                case Events.ConnectToTV: {
                    connectToTV(typeof payload === 'string' ? payload.trim() : '');
                    break;
                }
                default: {
                    sendError(createInstallerError('UNKNOWN', 'The service received an unknown event type.'));
                    break;
                }
            }
        }
    });

    const appAccess = express();

    appAccess.use(express.urlencoded({ extended: false }));

    appAccess.use((request, response) => {
        if (request.method !== 'GET') {
            const reportFailure = (status, error) => {
                const failure = toInstallerError(error, 'CERTIFICATE_CREATE_FAILED');
                failure.detail = redact(failure.detail);
                broadcastError(failure);
                response.status(status).json({ error: failure.detail, code: failure.installerCode });
            };

            let body = null;
            // The parser's own message would quote the input, which holds the access token.
            try { body = JSON.parse(request.body.code); } catch (_) { }
            if (!body || !body.access_token || !body.userId) {
                reportFailure(400, createInstallerError('CERTIFICATE_CREATE_FAILED', 'The Samsung account response is incomplete or not valid JSON.'));
                return;
            }
            if (certificateAttempt) {
                // Two certificates from one double click would leave apps signed with the one that is overwritten.
                reportFailure(409, createInstallerError('CERTIFICATE_CREATE_FAILED', 'A certificate is already being created. Please wait.'));
                return;
            }
            if (!isTV && (!adbClient || !isConnected)) {
                const error = createInstallerError('TV_NOT_CONNECTED', 'The connection to the TV was lost before the certificate was created.');
                log('ERROR', toLogLine(error));
                broadcast(Events.ConnectToTV, { success: false, error: toPayload(error) });
                response.status(503).send('Connection between the TV and the device was broken. Please reconnect to your TV from the previous page and try again.');
                return;
            }

            const accessInfo = {
                accessToken: body.access_token,
                userId: body.userId
            };

            const authorInfo = {
                name: 'TizenBrew',
                email: body.inputEmailID,
                // Randomly generate a password
                password: Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-4),
                privilegeLevel: 'Partner'
            };

            const attempt = {};
            certificateAttempt = attempt;
            // An attempt that already timed out may still finish later and must not replace anything then.
            const checkActive = () => {
                if (certificateAttempt !== attempt) throw createInstallerError('CERTIFICATE_CREATE_FAILED', 'The certificate arrived after the time limit and was discarded.');
            };

            async function createCert() {
                const client = isTV ? await createAdbConnection() : adbClient;
                const reusableAuthor = findReusableAuthor(readConfig());
                log('INFO', `Certificate creation started with ${reusableAuthor ? 'the existing' : 'a new'} author certificate.`);
                const certificate = await createSamsungCertificate(authorInfo, accessInfo, client, isTV, reusableAuthor,
                    isTV ? [] : library.getTvs().map(tv => tv.duid).filter(Boolean));
                checkActive();
                const profilePath = '/home/owner/share/tmp/sdk_tools/device-profile.xml';
                // The profile goes first: without it on the TV the new certificate is useless and the old one is kept.
                if (isTV) {
                    if (!existsSync('/home/owner/share/tmp/sdk_tools')) mkdirRecursive(`/home/owner/share/tmp/sdk_tools`);
                    writeFileSync(profilePath, certificate.distributorXML);
                } else {
                    await pushToTV(profilePath, Buffer.alloc ? Buffer.from(certificate.distributorXML, 'utf8') : new Buffer(certificate.distributorXML, 'utf8'));
                    checkActive();
                }
                if (backupConfig()) log('INFO', 'The previous certificates were backed up.');
                const currentConfig = readConfig();
                currentConfig.authorCert = encodeBinary(certificate.authorCert);
                currentConfig.distributorCert = encodeBinary(certificate.distributorCert);
                currentConfig.password = certificate.password;
                currentConfig.authorReused = certificate.authorReused;
                currentConfig.authorRejected = false;
                if (!isTV) {
                    currentConfig.duids = certificate.duids;
                    currentConfig.profile = certificate.distributorXML;
                }
                writeConfig(currentConfig);
                const tv = !isTV && connectedTv && connectedTv.tv;
                if (tv) library.updateTv(tv.id, { duid: certificate.duids[0], profile: createHash('sha256').update(certificate.distributorXML).digest('hex').slice(0, 16) });
                // An earlier backup does not have this certificate.
                if (!isTV) library.setBackedUpAt(null);
                return certificate.authorReused;
            }

            let timer;
            const timeLimit = new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(`Samsung did not answer within ${Math.round(certificateTimeout / 1000)} seconds.`)), certificateTimeout);
            });
            Promise.race([createCert(), timeLimit]).then(authorReused => {
                clearTimeout(timer);
                certificateAttempt = null;
                log('INFO', 'The new certificate was saved.');
                broadcast(Events.InstallPackage, { response: 1, authorReused });
                response.status(200).send('Certificate creation was successful. You can now close this window.');
            }, error => {
                clearTimeout(timer);
                certificateAttempt = null;
                reportFailure(500, createInstallerError('CERTIFICATE_CREATE_FAILED', error.message));
            });
        } else {
            response.send(AccessInfoHTMLPage);
        }
    });

    listenLocally(appAccess, authPort);
}

!isTV && module.exports.onStart();
