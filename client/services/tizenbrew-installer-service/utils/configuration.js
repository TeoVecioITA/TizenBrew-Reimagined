"use strict";

const { existsSync, readFileSync, writeFileSync, mkdirSync } = require('fs');
const { homedir } = require('os');

function getConfigPath() {
    return `${homedir()}/share/tizenbrewInstallerConfig.json`;
}

function emptyConfig() {
    return {
        authorCert: null,
        distributorCert: null,
        password: null
    };
}

function readConfig() {
    if (!existsSync(getConfigPath())) return emptyConfig();
    // The parser's own message would quote the file, which holds the certificate password.
    try { return JSON.parse(readFileSync(getConfigPath(), 'utf8')) || emptyConfig(); }
    catch (_) { return emptyConfig(); }
}

function writeConfig(config) {
    if (!existsSync(`${homedir()}/share`)) {
        mkdirSync(`${homedir()}/share`);
    }

    writeFileSync(getConfigPath(), JSON.stringify(config, null, 4));
}

function hasCertificates(config) {
    return Boolean(config.authorCert && config.distributorCert && config.password);
}

/**
 * Copies the config beside itself before its certificates are removed or replaced. An app can only be updated with
 * the author certificate it was installed with, and a new one can never be made identical to it.
 * Returns the backup path, or null when there was nothing worth keeping.
 */
function backupConfig() {
    if (!existsSync(getConfigPath())) return null;
    const content = readFileSync(getConfigPath());
    let config = null;
    try { config = JSON.parse(content.toString('utf8')); } catch (_) { }
    if (config && !config.authorCert && !config.distributorCert) return null;

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${homedir()}/share/tizenbrewInstallerConfig.${stamp}.backup.json`;
    writeFileSync(backupPath, content, { flag: 'wx', mode: 0o600 });
    return backupPath;
}

module.exports = {
    readConfig,
    writeConfig,
    hasCertificates,
    backupConfig
};
