"use strict";

const isTV = typeof tizen !== 'undefined';
// Required due to svdca.samsungqbe.com certificate expiring and Samsung not doing anything.
// Also for older Tizen TVs who had their root certificate break.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

module.exports.onStart = function () {
    const express = require('express');
    const request = require('./utils/HttpClient.js');
    const adbhost = require('adbhost');
    const { readConfig, writeConfig } = require('./utils/configuration.js');
    const { fetchLatestRelease } = require('./utils/GitHubAPI.js')
    const { createSamsungCertificate, resignPackage } = require('./utils/SamsungCertificateCreation.js');
    const { writeFileSync, readFileSync, readdirSync, statSync, mkdirSync, existsSync, appendFileSync } = require('fs');
    const { setValue } = require('./utils/Buxton2.js');
    const { join, dirname } = require('path');
    const { parsePackage, installPackage } = require('./utils/PackageInstallation.js');
    const { Connection, Events } = require('./utils/wsCommunication.js');
    const { homedir } = require('os');
    const AccessInfoHTMLPage = require('./utils/HTMLPage.js');
    const PushFile = require('./utils/FilePusher.js');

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

    let WebSocket;
    let adbClient;
    let connectionPromise = null;
    let activeDeviceIp = null;
    let reconnectEnabled = false;
    let reconnectTimer = null;
    let reconnectAttempt = 0;
    let installInProgress = false;
    let connectionState = { status: 'DISCONNECTED', ip: null, attempt: 0 };
    const wsClients = new Set();
    const configuredReconnectLimit = Number.parseInt(process.env.TBI_MAX_RECONNECT_ATTEMPTS || '5', 10);
    const maxReconnectAttempts = Number.isFinite(configuredReconnectLimit) ? Math.max(0, Math.min(20, configuredReconnectLimit)) : 5;
    let wsClient = null;
    let canConnectToDevice = null;
    let isConnected = false;
    if (process.version === 'v4.4.3') {
        WebSocket = require('ws-old');
    } else {
        WebSocket = require('ws-new');
    }

    const app = express();
    app.get('/__tizenbrew_reimagined/health', (_, res) => res.type('text/plain').send('tizenbrew-reimagined-service-v1'));
    if (!isTV) {
        // Enable static file serving for frontend
                log('INFO', 'Local installer UI is listening on port 8091.');
        if (existsSync(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`)) {
            app.use(express.static(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`));
        } else app.use(express.static(join(__dirname, '../../')));
    }

    app.get('/ui/dist/index.html/desktop', (_, res) => {
        if (existsSync(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`)) {
            res.sendFile(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client/ui/dist/index.html`);
        } else res.sendFile((join(__dirname, '../../ui/dist/index.html')));
    });

    app.get('/ui/dist/index.html/guide', (_, res) => {
        if (existsSync(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client`)) {
            res.sendFile(`${process.platform === 'win32' ? 'C:\\' : '/'}snapshot/client/ui/dist/index.html`);
        } else res.sendFile((join(__dirname, '../../ui/dist/index.html')));
    });

    let isTizen7OrHigher = isTV && Number(tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version').split('.')[0]) >= 7;
    const isTizen3 = isTV && tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version').startsWith('3.0');
    const server = app.listen(8091);
    const wsServer = new WebSocket.Server({ server });

    function setConnectionState(status, details = {}) {
        if (connectionState.status !== status) log(status === 'ERROR' ? 'ERROR' : status === 'UNSTABLE' ? 'WARNING' : 'INFO', `Connection state changed to ${status}.`);
        connectionState = { status, ip: activeDeviceIp, attempt: 0, ...details };
        const event = JSON.stringify({ type: Events.ConnectionStatus, payload: connectionState });
        for (const client of wsClients) {
            if (client.readyState === WebSocket.OPEN) client.send(event);
        }
    }

    function stopReconnect() {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    function scheduleReconnect() {
        if (isTV || !reconnectEnabled || reconnectTimer || connectionPromise) return;
        if (reconnectAttempt >= maxReconnectAttempts) {
            setConnectionState('ERROR', { message: 'Reconnect attempts exhausted.' });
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
            }).catch(() => scheduleReconnect());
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
            const onFailure = (error) => {
                const wasActiveClient = adbClient === client;
                if (wasActiveClient) {
                    adbClient = null;
                    isConnected = false;
                }
                if (error) log('WARNING', `ADB connection ended: ${error.message}`);
                if (connected && wasActiveClient) {
                    setConnectionState('DISCONNECTED', { message: error?.message || 'ADB connection closed.' });
                    scheduleReconnect();
                } else if (!connected) {
                    finish(error || new Error('ADB connection closed before it was established.'));
                }
            };
            try {
                client = adbhost.createConnection({ host, port: 26101 });
                const stream = client._stream;
                timeout = setTimeout(() => {
                    if (client === adbClient) adbClient = null;
                    try { stream.destroy(); } catch (_) { }
                    finish(new Error('Connection to the TV timed out after 8 seconds.'));
                }, 8000);
                stream.on('connect', () => {
                    connected = true;
                    activeDeviceIp = host;
                    adbClient = client;
                    isConnected = true;
                    finish();
                    if (!isTV) reconnectEnabled = true;
                    setConnectionState('CONNECTED');
                });
                stream.on('error', onFailure);
                stream.on('close', () => onFailure());
            } catch (error) {
                finish(new Error(`ADB connection error: ${error.message}`));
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


    function mkdirRecursive(targetDir) {
        if (existsSync(targetDir)) return;
        const parent = dirname(targetDir);
        if (!existsSync(parent)) {
            mkdirRecursive(parent);
        }
        mkdirSync(targetDir);
    }

    wsServer.on('connection', (ws) => {
        const wsConn = new Connection(ws);
        wsClient = wsConn;
        wsClients.add(ws);
        ws.send(JSON.stringify(wsConn.Event(Events.ConnectionStatus, connectionState)));
        ws.on('close', () => {
            wsClients.delete(ws);
            if (wsClient === wsConn) wsClient = null;
        });
        ws.on('message', (message) => {
            let msg;
            try {
                msg = JSON.parse(message)
            } catch (e) {
                return wsConn.send(wsConn.Event(Events.Error, `Invalid JSON: ${message}`));
            }

            async function parseAndInstall(buffer) {
                const pkg = await parsePackage(buffer);
                if (!pkg) throw new Error('The selected file is not a supported Tizen WGT or TPK package.');
                wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.installing'));
                const packagePath = `/home/owner/share/tmp/sdk_tools/package.${pkg.isWgt ? 'wgt' : 'tpk'}`;
                if (isTV) {
                    if (!existsSync('/home/owner/share/tmp/sdk_tools')) mkdirRecursive('/home/owner/share/tmp/sdk_tools');
                    writeFileSync(packagePath, buffer);
                } else {
                    if (!adbClient || !isConnected) throw new Error('The TV connection was lost before file transfer. Reconnect and start the install again.');
                    await new Promise((resolve, reject) => {
                        try { PushFile(adbClient, packagePath, buffer, error => error ? reject(error) : resolve()); }
                        catch (error) { reject(error); }
                    });
                    if (payload.url === 'reisxd/TizenBrewInstaller' && existsSync(`${homedir()}/share/tizenbrewInstallerConfig.json`)) {
                        await new Promise((resolve, reject) => {
                            try {
                                PushFile(adbClient, '/home/owner/share/tizenbrewInstallerConfig.json', readFileSync(`${homedir()}/share/tizenbrewInstallerConfig.json`), error => error ? reject(error) : resolve());
                            } catch (error) { reject(error); }
                        });
                    }
                }

                if (isTizen3 && isTV) {
                    const result = await Promise.resolve(installPackage(packagePath, pkg.packageId));
                    setValue('db/sdk/develop/ip', 'string', '127.0.0.1');
                    setValue('db/sdk/develop/mode', 'int32', '1');
                    wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.installed'));
                    wsConn.send(wsConn.Event(Events.InstallPackage, { response: 0, result: String(result) }));
                    log('INFO', 'Package install command completed.');
                    return;
                }

                const client = isTV ? await createAdbConnection() : adbClient;
                const result = await installPackage(packagePath, pkg.packageId, client);
                if (/install failed/i.test(String(result))) throw new Error(String(result).trim());
                wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.installed'));
                wsConn.send(wsConn.Event(Events.InstallPackage, { response: 0, result: String(result) }));
                log('INFO', 'Package install command completed.');
                if (isTV && client?._stream) {
                    setTimeout(() => {
                        if (!client._stream.destroyed) client._stream.destroy();
                    }, 5000);
                }
            }

            async function resignOrInstall(buffer) {
                if (isTizen7OrHigher) {
                    const config = readConfig();
                    const certificates = {
                        authorCert: Buffer.from(config.authorCert, 'base64').toString('binary'),
                        distributorCert: Buffer.from(config.distributorCert, 'base64').toString('binary'),
                        password: config.password
                    };

                    wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.resigning'));
                    const resignedBuffer = await resignPackage(certificates, buffer);
                    wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.parsing'));
                    await parseAndInstall(resignedBuffer);
                } else {
                    wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.parsing'));
                    await parseAndInstall(buffer);
                }
            }

            function reportInstallError(error) {
                const message = error && error.message ? error.message : String(error);
                log('ERROR', 'Package installation failed.');
                wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.failed'));
                wsConn.send(wsConn.Event(Events.Error, message));
            }

            function checkPrecondition() {
                if (!isTizen3 && isTV) {
                    if (canConnectToDevice !== null && !canConnectToDevice) {
                        wsConn.send(wsConn.Event(Events.Error, 'errors.debuggingNotEnabled'));
                        return false;
                    } else if (canConnectToDevice === null) return false;
                }
                if (isTizen7OrHigher) {
                    // Check if we have author and distributor certificates
                    const config = readConfig();
                    if (!config.authorCert || !config.distributorCert || !config.password) {
                        wsConn.send(wsConn.Event(Events.InstallPackage, { response: 2 }));
                        return false;
                    }
                }

                if (!isTV && (!adbClient || !isConnected)) {
                    // Somethings wrong.
                    wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false }))
                    return false;
                }

                return true;
            }

            const { type, payload } = msg;

            switch (type) {
                case Events.InstallPackage: {
                    if (!checkPrecondition()) return;
                    if (installInProgress) {
                        wsConn.send(wsConn.Event(Events.Error, 'An installation is already in progress. Please wait for it to finish.'));
                        return;
                    }
                    installInProgress = true;
                    log('INFO', 'Package installation started.');
                    (async () => {
                        if (typeof payload?.url !== 'string' || !payload.url) throw new Error('No package or repository was selected.');
                        let buffer;
                        if (payload.url.split('/').length === 2) {
                            wsConn.send(wsConn.Event(Events.InstallationStatus, 'installStatus.fetching'));
                            const release = await fetchLatestRelease(payload.url);
                            const asset = release?.assets?.find(a => a.name.endsWith('.wgt') || a.name.endsWith('.tpk'));
                            if (!asset?.browser_download_url) throw new Error('The latest release has no WGT or TPK package.');
                            const response = await request(asset.browser_download_url, 60000);
                            if (!response.ok) throw new Error(`Package download failed with HTTP ${response.status}.`);
                            buffer = await response.buffer();
                        } else {
                            buffer = readFileSync(payload.url);
                        }
                        await resignOrInstall(buffer);
                    })().then(() => { installInProgress = false; }, error => {
                        reportInstallError(error);
                        installInProgress = false;
                    });
                    break;
                }

                case Events.NavigateDirectory: {
                    const directory = readdirSync(payload);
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
                    if (!checkPrecondition()) return;
                    if (installInProgress) {
                        wsConn.send(wsConn.Event(Events.Error, 'An installation is already in progress. Please wait for it to finish.'));
                        return;
                    }
                    installInProgress = true;
                    log('INFO', 'Local package installation started.');
                    Promise.resolve().then(() => resignOrInstall(Buffer.from(payload, 'base64')))
                        .then(() => { installInProgress = false; }, error => {
                            reportInstallError(error);
                            installInProgress = false;
                        });
                    break;
                }
                case Events.DeleteConfiguration: {
                    const config = readConfig();
                    config.authorCert = null;
                    config.distributorCert = null;
                    config.password = null;
                    writeConfig(config);
                    wsConn.send(wsConn.Event(Events.DeleteConfiguration, null));
                    break;
                }
                case Events.ConnectToTV: {
                    if (typeof payload !== 'string' || !payload.trim()) {
                        const message = 'Enter the TV IP address.';
                        setConnectionState('ERROR', { message });
                        wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false, error: message }));
                        break;
                    }
                    if (connectionPromise) {
                        wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false, error: 'A TV connection attempt is already in progress.' }));
                        break;
                    }
                    stopReconnect();
                    reconnectEnabled = false;
                    reconnectAttempt = 0;
                    if (adbClient && activeDeviceIp !== payload.trim()) {
                        const previousClient = adbClient;
                        adbClient = null;
                        isConnected = false;
                        try { previousClient._stream.destroy(); } catch (_) { }
                    }
                    activeDeviceIp = payload.trim();
                    try {
                        createAdbConnection(activeDeviceIp)
                            .then(client => {
                                adbClient = client;
                                wsConn.send(wsConn.Event(Events.ConnectToTV, { success: true }));
                                const sysinfoCommand = adbClient.createStream('sysinfo:');
                                sysinfoCommand.on('data', (data) => {
                                    const INFOBUF_MAXLEN = 64;
                                    const platform_version = data.slice(INFOBUF_MAXLEN * 3, INFOBUF_MAXLEN * 4).toString().replace(/\0/g, '');
                                    isTizen7OrHigher = Number(platform_version.split('.')[0]) >= 7;
                                });
                            })
                            .catch(err => {
                                setConnectionState('ERROR', { message: err.message });
                                wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false, error: err.message }));
                            });
                    } catch (e) {
                        setConnectionState('ERROR', { message: e.message });
                        wsConn.send(wsConn.Event(Events.ConnectToTV, { success: false, error: e.message }));
                    }
                    break;
                }
                default: {
                    wsConn.send(wsConn.Event(Events.Error, 'Invalid event type.'));
                    break;
                }
            }
        });
    });

    const appAccess = express();

    appAccess.use(express.urlencoded({ extended: false }));

    appAccess.use((request, response) => {
        if (request.method !== 'GET') {
            const body = JSON.parse(request.body.code);
            const accessInfo = {
                accessToken: body.access_token,
                userId: body.userId
            };

            // Randomly generate a password
            const password = Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-4);

            const authorInfo = {
                name: 'TizenBrew',
                email: body.inputEmailID,
                password: password,
                privilegeLevel: 'Partner'
            };

            function createCert() {
                createSamsungCertificate(authorInfo, accessInfo, adbClient, isTV)
                    .then(certificate => {
                        const currentConfig = readConfig();
                        currentConfig.authorCert = Buffer.from(certificate.authorCert, 'binary').toString('base64');
                        currentConfig.distributorCert = Buffer.from(certificate.distributorCert, 'binary').toString('base64');
                        currentConfig.password = password;
                        if (isTV) {
                            if (!existsSync('/home/owner/share/tmp/sdk_tools')) mkdirRecursive(`/home/owner/share/tmp/sdk_tools`);
                            writeFileSync('/home/owner/share/tmp/sdk_tools/device-profile.xml', certificate.distributorXML);
                        } else {
                            PushFile(adbClient, '/home/owner/share/tmp/sdk_tools/device-profile.xml', Buffer.from(certificate.distributorXML, 'utf8'), () => {
                                console.log('Device profile pushed to TV');
                            });
                        }
                        writeConfig(currentConfig);
                        if (wsClient) {
                            wsClient.send(wsClient.Event(Events.InstallPackage, { response: 1 }));
                        }
                        response.status(200).send('Certificate creation was successful. You can now close this window.');
                    })
                    .catch(err => {
                        response.status(500).json({ error: err.message });
                    });
            }

            if (isTV) {
                if (!adbClient && !isConnected) {
                    createAdbConnection().then(adbClient => {
                        createCert();
                    }).catch(err => {
                        response.status(500).json({ error: err.message });
                    });
                } else createCert();
            } else if (!adbClient || !isConnected) {
                response.send('Connection between the TV and the device was broken. Please reconnect to your TV from the previous page and try again.');
                if (wsClient) wsClient.send(wsClient.Event(Events.ConnectToTV, { success: false }))
            } else createCert();
        } else {
            response.send(AccessInfoHTMLPage);
        }
    });

    appAccess.listen(4794);
}

!isTV && module.exports.onStart();
