"use strict";

const { redact } = require('./InstallerError.js');
const { isIpv4, isPrivate } = require('./NetworkInfo.js');

const MAX_LOG_LINES = 150;

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Takes out what identifies the user. Addresses of the home network stay, because most problems are about them. */
function hidePrivateData(text, user) {
    let result = redact(text);
    if (user.home) {
        result = result.replace(new RegExp(escapeRegExp(user.home).replace(/\\\\|\//g, '[\\\\/]+'), 'gi'), '~');
    }
    if (user.name && user.name.length > 2) {
        result = result.replace(new RegExp(`(^|[^A-Za-z0-9])${escapeRegExp(user.name)}(?![A-Za-z0-9])`, 'gi'), '$1[user]');
    }
    if (user.host && user.host.length > 2) result = result.replace(new RegExp(escapeRegExp(user.host), 'gi'), '[computer]');
    return result
        .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
        .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
        .replace(/\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b/gi, '[mac]')
        .replace(/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{0,4}\b|\b(?:[0-9a-f]{1,4}:)+:[0-9a-f:]*/gi, '[ipv6]')
        .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, address => !isIpv4(address) || isPrivate(address) || /^(?:127|0)\./.test(address) || address === '1.0.0.127' ? address : '[public ip]');
}

/** The text for a bug report. */
function buildDiagnostics(data, user) {
    const { connection, lastJob, network } = data;
    const lines = [
        'TizenBrew Reimagined - diagnostics',
        `Version: ${data.version}`,
        `System: ${data.system}`,
        `Date: ${data.date}`,
        '',
        `TV connection: ${connection.status}${connection.ip ? ` (${connection.ip})` : ''}${connection.code ? ` [${connection.code}]` : ''}`,
        `TV model: ${data.tvModel || 'unknown'}`,
        `Tizen: ${data.tizenVersion || 'unknown'}`,
        `Certificate: ${data.hasCertificate ? 'present' : 'none'}`,
        `Network adapters: ${network.map(adapter => `${adapter.address} (${adapter.kind}${adapter.isRecommended ? ', in use' : ''})`).join(', ') || 'none'}`,
        ''
    ];
    if (lastJob) {
        const { result } = lastJob;
        lines.push(`Last action: ${lastJob.kind} ${lastJob.packageId || lastJob.repo || lastJob.marketFile || ''} - ${lastJob.running ? 'running' : !result ? 'waiting for sign-in' : result.ok ? 'ok' : 'failed'}`);
        if (result && result.error) lines.push(`Error: [${result.error.code}] ${String(result.error.detail || '').replace(/\s+/g, ' ').trim()}`);
        lines.push('');
    }
    const log = String(data.log || '').split(/\r?\n/).filter(Boolean).slice(-MAX_LOG_LINES);
    lines.push(`Log (last ${log.length} lines):`);
    return hidePrivateData(lines.concat(log).join('\n'), user);
}

module.exports = { buildDiagnostics, hidePrivateData };
