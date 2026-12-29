import bundle from '../../../../services/tizenbrew-installer-service/utils/bundle.json';
export const isTV = typeof tizen !== 'undefined';
// The program answers this computer only at its own name. Any other address is a phone that was let in.
export const isPhone = !isTV && typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

const PACKAGE_NAMES = {
    xvvl3S1bvH: 'TizenBrew',
    xvvl3S1bTI: 'TizenBrew Installer'
};

const REPO_NAMES = {
    'reisxd/tizenbrew': 'TizenBrew',
    'reisxd/tizenbrewinstaller': 'TizenBrew Installer'
};
bundle.apps.forEach(app => { REPO_NAMES[app.repo.toLowerCase()] = app.name; });

// icon: picked in AlertIcon.jsx. actions: button order in ProblemDialog, the first one is the main one.
// tvText: other wording for the installer that runs on the TV, where there is no computer to connect from.
// toast: a short notice is enough, the full explanation stays available from the history.
const CATALOGUE = {
    AUTHOR_CERT_MISMATCH: { icon: 'certificate', actions: ['reinstall'] },
    CERTIFICATE_INVALID: { icon: 'certificate', actions: ['signInAgain'] },
    SIGNING_FAILED: { icon: 'certificate', actions: ['retry', 'signInAgain'] },
    CERTIFICATE_CREATE_FAILED: { icon: 'certificate', actions: ['openSignIn'] },
    TV_STORAGE_FULL: { icon: 'storage', actions: ['retry'] },
    TV_VERSION_UNSUPPORTED: { icon: 'tv', actions: [] },
    TV_VERSION_UNKNOWN: { icon: 'tv', actions: ['retry'] },
    INSTALL_FAILED: { icon: 'error', actions: ['retry', 'openDownload'] },
    INSTALL_NO_RESPONSE: { icon: 'tv', actions: ['retry'] },
    UNINSTALL_FAILED: { icon: 'error', actions: ['retry'] },
    INSTALL_IN_PROGRESS: { icon: 'warning', actions: [], tone: 'warning', toast: true },
    PACKAGE_INVALID: { icon: 'error', actions: ['openDownload'] },
    FILE_TRANSFER_FAILED: { icon: 'connection', actions: ['retry'] },
    GITHUB_NOT_FOUND: { icon: 'download', actions: [] },
    GITHUB_RATE_LIMIT: { icon: 'download', actions: ['openDownload'], tone: 'warning' },
    GITHUB_NO_PACKAGE: { icon: 'download', actions: ['openDownload'] },
    DOWNLOAD_FAILED: { icon: 'download', actions: ['retry', 'openDownload'] },
    NETWORK_OFFLINE: { icon: 'connection', actions: ['retry'] },
    MARKET_UNAVAILABLE: { icon: 'connection', actions: ['retry'] },
    MARKET_INVALID: { icon: 'certificate', actions: [] },
    MARKET_FILE_UNKNOWN: { icon: 'download', actions: [] },
    MARKET_HASH_MISMATCH: { icon: 'certificate', actions: ['retry'] },
    IP_INVALID: { icon: 'connection', actions: ['openGuide'], tone: 'warning' },
    CONNECT_IN_PROGRESS: { icon: 'warning', actions: [], tone: 'warning', toast: true },
    TV_REFUSED: { icon: 'connection', actions: ['checkConnection', 'openGuide'], tvText: 'DEBUGGING_NOT_ENABLED' },
    TV_RESET: { icon: 'connection', actions: ['checkConnection', 'openGuide'], tvText: 'DEBUGGING_NOT_ENABLED' },
    TV_TIMEOUT: { icon: 'connection', actions: ['checkConnection', 'openGuide'], tvText: 'DEBUGGING_NOT_ENABLED' },
    TV_CONNECTION_LOST: { icon: 'connection', actions: ['checkConnection', 'openGuide'] },
    TV_NOT_CONNECTED: { icon: 'connection', actions: ['checkConnection', 'openGuide'], tone: 'warning', tvText: 'TV_NOT_READY' },
    RECONNECT_FAILED: { icon: 'connection', actions: ['checkConnection', 'openGuide'] },
    DEBUGGING_NOT_ENABLED: { icon: 'tv', actions: ['openGuide'], tone: 'warning' },
    SERVICE_OFFLINE: { icon: 'connection', actions: [], tone: 'warning' },
    UNKNOWN: { icon: 'error', actions: [] }
};

const CONNECTION_CODES = ['FILE_TRANSFER_FAILED', 'TV_REFUSED', 'TV_RESET', 'TV_TIMEOUT', 'TV_CONNECTION_LOST', 'TV_NOT_CONNECTED', 'RECONNECT_FAILED'];

// Text keys that older service versions send in place of an error object.
const LEGACY_KEYS = {
    'errors.debuggingNotEnabled': 'DEBUGGING_NOT_ENABLED',
    'installerDesktop.sdbConnectionRefused': 'TV_REFUSED',
    'installerDesktop.sdbConnectionReset': 'TV_RESET'
};

let counter = 0;
export function createId(prefix) {
    counter += 1;
    return `${prefix}-${Date.now()}-${counter}`;
}

function isKnown(code) {
    return Object.prototype.hasOwnProperty.call(CATALOGUE, code);
}

export function problemInfo(code) {
    return CATALOGUE[isKnown(code) ? code : 'UNKNOWN'];
}

export function isConnectionProblem(code) {
    return CONNECTION_CODES.indexOf(code) !== -1;
}

export function problemKey(code, field) {
    const info = problemInfo(code);
    return `problems.${(isTV && info.tvText) || code}.${field}`;
}

// Where the file of a repository can be downloaded by hand. An older release may have it when the latest has none.
export function downloadPage(code, repo) {
    if (isTV || !/^[\w.-]+\/[\w.-]+$/.test(repo || '')) return null;
    return `https://github.com/${repo}/releases${code === 'GITHUB_NO_PACKAGE' ? '' : '/latest'}`;
}

// The old version is gone. Without an answer from the TV nobody knows whether the new one is there.
export function removedKey(code, field) {
    return `alerts.removed.${code === 'INSTALL_NO_RESPONSE' ? 'unconfirmed.' : ''}${field}`;
}

export function repoName(repo) {
    if (typeof repo !== 'string' || !repo) return undefined;
    return REPO_NAMES[repo.toLowerCase()] || repo.split('/').pop();
}

export function appName(source) {
    return PACKAGE_NAMES[source?.packageId] || repoName(source?.repo) || source?.label || source?.app;
}

export function toProblem(raw, extraContext) {
    const isObject = raw !== null && typeof raw === 'object';
    const given = isObject ? raw.code : (LEGACY_KEYS[raw] || raw);
    const code = isKnown(given) ? given : 'UNKNOWN';
    let detail = isObject ? (raw.detail || raw.message || '') : (code === 'UNKNOWN' ? raw : '');
    if (isObject && raw.code && code === 'UNKNOWN') detail = `${raw.code}: ${detail}`;

    const context = { ...extraContext };
    const received = (isObject && raw.context) || {};
    Object.keys(received).forEach(key => {
        if (received[key] !== undefined && received[key] !== null) context[key] = received[key];
    });
    context.app = appName(context);

    return { id: createId('problem'), code, detail: detail ? String(detail) : '', context, timestamp: new Date().toISOString() };
}

// The fallbacks are worded to fit in the middle of a sentence, so no text may start with {{app}} or {{ip}}.
export function textValues(t, values) {
    return {
        ...values,
        app: values?.app || t('alerts.thisApp'),
        ip: values?.ip || t('alerts.thisAddress')
    };
}

export function notificationText(t, item) {
    if (item.key) return t(item.key, textValues(t, item.args));
    if (item.problem?.context.removed === true && item.problem.code !== 'AUTHOR_CERT_MISMATCH') return t(removedKey(item.problem.code, 'title'));
    if (item.problem) return t(problemKey(item.problem.code, 'title'), textValues(t, item.problem.context));
    return item.message || '';
}
