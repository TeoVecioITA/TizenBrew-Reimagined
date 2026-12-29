"use strict";

const { redact } = require('./InstallerError.js');
const { isIpv4, isPrivate } = require('./NetworkInfo.js');

const MAX_LOG_LINES = 150;
const MAX_REPORT_LINES = 40;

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

// In public every address gets a number, so it is still clear which ones are the same.
function hideAddresses(text) {
    const known = [];
    return text.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, address => {
        if (!isIpv4(address) || /^(?:127|0)\./.test(address) || address === '1.0.0.127') return address;
        if (known.indexOf(address) === -1) known.push(address);
        return `[address ${known.indexOf(address) + 1}]`;
    });
}

function nameSystem(platform, release, arch) {
    const build = Number(release.split('.')[2]);
    const name = platform === 'win32' ? `Windows ${build >= 22000 ? 11 : 10}` : platform === 'darwin' ? 'macOS' : platform === 'linux' ? 'Linux' : platform;
    return `${name} (${release}, ${arch})`;
}

/**
 * What a public issue says about the TV, the computer and the latest events, without anything that identifies the user.
 * @param {string[]} user.secrets Names and IDs of the TVs.
 */
function buildReport(data, user) {
    const { tv, info, check, connection, lastJob } = data;
    const hide = text => {
        const cleaned = (user.secrets || []).filter(secret => secret && secret.length > 2 && !/^(?:samsung|tizen)$/i.test(secret))
            .reduce((result, secret) => result.replace(new RegExp(escapeRegExp(secret), 'gi'), '[tv]'), String(text));
        return hideAddresses(hidePrivateData(cleaned, user));
    };
    const read = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const model = read(info && info.modelName || tv && tv.model);
    // The series starts with the year of the model, such as 23_NKL_UHD_T09.
    const series = read(info && info.model);
    const year = /^(\d{2})_/.exec(series);
    const tizen = read(data.tizenVersion || tv && tv.tizen);
    const system = nameSystem(data.platform, data.release, data.arch);
    const result = lastJob && lastJob.result;
    const details = [
        `Program: ${data.version}`,
        `System: ${system}`,
        `TV: ${model || 'unknown'}${series ? ` (${series})` : ''}`,
        `Tizen: ${tizen || 'unknown'}`,
        info && info.resolution && `Resolution: ${read(info.resolution)}`,
        `Connection: ${connection.status}${connection.code ? ` [${connection.code}]` : ''}`,
        check && `Check: ${check.steps.map(step => `${step.id} ${step.state}`).join(', ')}`,
        `Network: ${data.network.map(adapter => `${adapter.kind}${adapter.isRecommended ? ' (in use)' : ''}`).join(', ') || 'none'}`,
        `Certificate: ${data.hasCertificate ? `present${data.validUntil ? `, until ${String(data.validUntil).slice(0, 10)}` : ''}` : 'none'}`,
        lastJob && `Last action: ${lastJob.kind} ${lastJob.packageId || lastJob.repo || lastJob.marketFile || ''} - ${lastJob.running ? 'running' : !result ? 'waiting for sign-in' : result.ok ? 'ok' : 'failed'}`,
        result && result.error && `Error: [${result.error.code}] ${read(result.error.detail).slice(0, 200)}`
    ].filter(Boolean);
    // One text, so that an address has the same number everywhere.
    const lines = String(data.log || '').split(/\r?\n/).filter(Boolean).slice(-MAX_REPORT_LINES)
        .map(line => line.replace(/^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})\S*/, '$1').slice(0, 240));
    const text = hide(details.concat(lines).join('\n')).split('\n');
    return {
        system: `${system}, version ${data.version}`,
        tv: hide([model && `Samsung ${model}${year ? ` from 20${year[1]}` : ''}`, tizen && `Tizen ${tizen}`].filter(Boolean).join(', ')),
        details: text.slice(0, details.length),
        log: text.slice(details.length)
    };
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

module.exports = { buildDiagnostics, buildReport, hidePrivateData };
