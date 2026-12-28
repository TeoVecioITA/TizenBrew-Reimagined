"use strict";

const PACKAGE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const MAX_DETAIL_LENGTH = 4000;

// A factory instead of `class extends Error`: transpiled subclasses of Error are unreliable on the TV's Node 4.
function createInstallerError(code, detail, context) {
    const text = String(detail === undefined || detail === null ? '' : detail).trim().slice(0, MAX_DETAIL_LENGTH);
    const error = new Error(text || code);
    error.installerCode = code;
    error.detail = text;
    error.context = context || {};
    return error;
}

function isInstallerError(error) {
    return Boolean(error && error.installerCode);
}

// Wraps anything thrown into an installer error, keeping the code of errors that already have one.
function toInstallerError(error, fallbackCode, context) {
    if (isInstallerError(error)) {
        error.context = Object.assign({}, context, error.context);
        return error;
    }
    return createInstallerError(fallbackCode || 'UNKNOWN', error && error.message ? error.message : error, context);
}

function toPayload(error) {
    const installerError = toInstallerError(error);
    return {
        code: installerError.installerCode,
        detail: installerError.detail,
        context: installerError.context
    };
}

// Samsung's servers may echo request data back, so tokens and key material are removed before logging or display.
function redact(text) {
    return String(text)
        .replace(/((?:access_?token|refresh_?token|password|user_?id)["']?\s*[:=]\s*["']?)[^"'\s,;&}]+/gi, '$1[redacted]')
        .replace(/-----BEGIN [\s\S]*?(?:-----END [^-]*-----|$)/g, '[redacted]')
        // Base64 includes slashes. File paths do too, but no digits, which 40 characters of base64 practically always have.
        .replace(/[A-Za-z0-9+/_=-]{40,}/g, match => match.indexOf('/') !== -1 && !/[0-9+=]/.test(match) ? match : '[redacted]');
}

function toLogLine(error) {
    const payload = toPayload(error);
    const detail = redact(payload.detail).replace(/\s+/g, ' ').trim().slice(0, 500);
    return `[${payload.code}] ${detail || 'No further detail.'}`;
}

function classifyFailureText(text, fallbackCode) {
    if (/author\s+cert\w*\s+(?:is\s+|does\s+|do\s+)?(?:not\s+match|mis-?match)/i.test(text)) return 'AUTHOR_CERT_MISMATCH';
    if (/(?:not enough|insufficient|no)\s+(?:free\s+|disk\s+|storage\s+)*(?:space|storage|memory)|storage\s+(?:is\s+)?full|ENOSPC/i.test(text)) return 'TV_STORAGE_FULL';
    if (/(?:required|platform|api|tizen|os)[\s_-]*version|unsupported\s+(?:api|platform|tizen|version)|(?:not|in)[\s-]?compatible/i.test(text)) return 'TV_VERSION_UNSUPPORTED';
    if (/certificat|signature|\bcert\b/i.test(text)) return 'CERTIFICATE_INVALID';
    if (/\[\s*118\s*,\s*-11\s*\]/.test(text)) return 'AUTHOR_CERT_MISMATCH';
    if (/\[\s*118\s*,\s*-12\s*\]/.test(text)) return 'CERTIFICATE_INVALID';
    return fallbackCode;
}

// Returns null when the output does not describe a failure.
function classifyInstallOutput(output, context) {
    const text = String(output === undefined || output === null ? '' : output).trim();
    if (!text) return createInstallerError('INSTALL_NO_RESPONSE', 'The TV closed the install command without any output.', context);
    const explicitFailure = /\b(?:install|download)\s+fail/i.test(text);
    if (!explicitFailure) {
        if (/\binstall completed\b|key\[end\]\s*val\[ok\]/i.test(text)) return null;
        if (!/\bfail(?:ed|ure)?\b|\berror\b|\bnot found\b|\bpermission denied\b/i.test(text)) return null;
    }
    return createInstallerError(classifyFailureText(text, 'INSTALL_FAILED'), text, context);
}

// The output of vd_appuninstall differs between TV models. Only a clear failure is reported, because the
// result of the reinstall that follows is the reliable answer.
function classifyUninstallOutput(output, context) {
    const text = String(output === undefined || output === null ? '' : output).trim();
    if (/vd_appuninstall[^\n]*(?:not found|inaccessible|denied)|permission denied|unknown command/i.test(text)) {
        return createInstallerError('UNINSTALL_FAILED', text, context);
    }
    if (/\buninstall completed\b|key\[end\]\s*val\[ok\]/i.test(text)) return null;
    if (/not installed|no such (?:app|package)|(?:app|package)[^\n]*(?:not found|not exist)/i.test(text)) return null;
    if (/\bfail(?:ed|ure)?\b|\berror\b/i.test(text)) return createInstallerError('UNINSTALL_FAILED', text, context);
    return null;
}

function classifyConnectionError(error, context) {
    if (isInstallerError(error)) return toInstallerError(error, null, context);
    const systemCode = error && error.code ? String(error.code) : '';
    const message = error && error.message ? error.message : String(error || '');
    let code = 'UNKNOWN';
    if (systemCode === 'ECONNREFUSED') code = 'TV_REFUSED';
    else if (/^(?:ECONNRESET|ECONNABORTED|EPIPE)$/.test(systemCode)) code = 'TV_RESET';
    else if (/^(?:ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EHOSTDOWN|ENETDOWN|EADDRNOTAVAIL)$/.test(systemCode)) code = 'TV_TIMEOUT';
    else if (/^(?:ENOTFOUND|EAI_AGAIN|EAI_NONAME|EINVAL)$/.test(systemCode)) code = 'IP_INVALID';
    else if (/ECONNREFUSED/.test(message)) code = 'TV_REFUSED';
    else if (/ECONNRESET|closed before/i.test(message)) code = 'TV_RESET';
    else if (/timed? ?out|EHOSTUNREACH|ENETUNREACH/i.test(message)) code = 'TV_TIMEOUT';
    return createInstallerError(code, message, context);
}

function classifyDownloadError(error, context) {
    if (isInstallerError(error)) return toInstallerError(error, null, context);
    const systemCode = error && error.code ? String(error.code) : '';
    const message = error && error.message ? error.message : String(error || '');
    const offline = /^(?:ENOTFOUND|EAI_AGAIN|EAI_NONAME|ENETUNREACH|ENETDOWN|EHOSTUNREACH)$/.test(systemCode);
    return createInstallerError(offline ? 'NETWORK_OFFLINE' : 'DOWNLOAD_FAILED', message, context);
}

function classifyGitHubStatus(status, statusText, repo) {
    const code = status === 404 ? 'GITHUB_NOT_FOUND' : status === 403 || status === 429 ? 'GITHUB_RATE_LIMIT' : 'DOWNLOAD_FAILED';
    return createInstallerError(code, `GitHub API error: HTTP ${status} ${statusText || ''}`, { repo, httpStatus: status });
}

function isValidPackageId(packageId) {
    return typeof packageId === 'string' && PACKAGE_ID_PATTERN.test(packageId);
}

module.exports = {
    createInstallerError,
    isInstallerError,
    toInstallerError,
    toPayload,
    toLogLine,
    redact,
    classifyInstallOutput,
    classifyUninstallOutput,
    classifyConnectionError,
    classifyDownloadError,
    classifyGitHubStatus,
    isValidPackageId
};
