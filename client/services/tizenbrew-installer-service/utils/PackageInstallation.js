const { execSync } = require('child_process');
const xml2js = require('xml2js');
const JSZip = require('jszip');
const { runCommand, outputToText } = require('./AdbShell.js');
const { toText } = require('./Library.js');
const { createInstallerError, toInstallerError, classifyInstallOutput, classifyUninstallOutput, isValidPackageId } = require('./InstallerError.js');

// Only wascmd is implemented, as pkgcmd (or native apps) are not available in Tizen 3.

const configuredTimeout = Number.parseInt(process.env.TBI_INSTALL_TIMEOUT_MS || '', 10);
const INSTALL_TIMEOUT = configuredTimeout > 0 ? configuredTimeout : 180000;
const UNINSTALL_TIMEOUT = Math.min(INSTALL_TIMEOUT, 60000);

// The last line of wascmd is "spend time for wascmd is [n]ms". Other result lines may be the last on some models,
// so they only shorten the wait.
function settleAfter(output) {
    const text = outputToText(output);
    if (/spend time for \w+ is \[\d+\]\s*ms/i.test(text)) return 0;
    if (/spend time|install failed|install completed/i.test(text)) return 2000;
    return null;
}

function installWithAdb(packagePath, id, adbClient) {
    // Install with vd_appinstall (wascmd wrapper for SDB)
    return runCommand(adbClient, `shell:0 vd_appinstall ${id} ${packagePath}`, { timeoutMs: INSTALL_TIMEOUT, settleAfter })
        .then(result => {
            const output = outputToText(result.output);
            const context = { packageId: id };
            const failure = classifyInstallOutput(output, context);
            if (result.reason === 'timeout' && (!failure || !output.trim())) {
                throw createInstallerError('INSTALL_NO_RESPONSE', `The TV did not report a result within ${Math.round(INSTALL_TIMEOUT / 1000)} seconds. ${output.trim()}`, context);
            }
            if (failure) throw failure;
            return output;
        });
}

function installWithWascmd(packagePath, id) {
    let output;
    try {
        output = execSync(`wascmd -i ${id} -p ${packagePath}`, { encoding: 'utf8' }) || 'wascmd finished with exit code 0.';
    } catch (error) {
        output = `${error.stdout || ''}${error.stderr || ''}`.trim() || error.message;
    }
    const failure = classifyInstallOutput(output, { packageId: id });
    if (failure) throw failure;
    return output;
}

// Resolves with the TV's output, or rejects with an installer error.
function installPackage(packagePath, id, adbClient) {
    if (!isValidPackageId(id)) return Promise.reject(createInstallerError('PACKAGE_INVALID', 'The package has an invalid package ID.'));
    if (adbClient) return installWithAdb(packagePath, id, adbClient);
    return new Promise(resolve => resolve(installWithWascmd(packagePath, id)));
}

function uninstallPackage(id, adbClient) {
    if (!isValidPackageId(id)) return Promise.reject(createInstallerError('UNINSTALL_FAILED', 'Invalid package ID.'));
    return runCommand(adbClient, `shell:0 vd_appuninstall ${id}`, { timeoutMs: UNINSTALL_TIMEOUT, settleAfter })
        .then(result => {
            const output = outputToText(result.output);
            const context = { packageId: id };
            const failure = classifyUninstallOutput(output, context);
            if (failure) throw failure;
            if (result.reason === 'timeout' && !output.trim()) {
                const timeout = createInstallerError('UNINSTALL_FAILED', `The TV did not answer the uninstall command within ${Math.round(UNINSTALL_TIMEOUT / 1000)} seconds.`, context);
                timeout.isTimeout = true;
                throw timeout;
            }
            return output;
        });
}

// The names of what an app may use on the TV, for example "tv.window".
function readPrivileges(root, isWgt) {
    const names = isWgt ? [].concat(root['tizen:privilege'] || []).map(item => item && item.$ && item.$.name)
        : [].concat(root.privileges || []).reduce((list, group) => list.concat(group && group.privilege || []), []);
    return names.map(name => toText(typeof name === 'string' ? name : name && name._, 200).replace(/^https?:\/\/[^/]+\/privilege\//, ''))
        .filter((name, index, all) => name && all.indexOf(name) === index).slice(0, 100);
}

function parsePackage(buffer) {
    // Only WGT packages are supported, as Tizen 3 does not support native apps.
    const parser = new xml2js.Parser();
    return JSZip.loadAsync(buffer)
        .then(zip => {
            const isWgt = Object.keys(zip.files).indexOf('config.xml') !== -1;
            const configXmlFile = isWgt ? zip.files['config.xml'] : zip.files['tizen-manifest.xml'];
            if (configXmlFile) {
                return configXmlFile.async('string')
                    .then(xmlString => parser.parseStringPromise(xmlString))
                    .then(result => {
                        const root = isWgt ? result.widget : result.manifest;
                        const readName = value => toText(typeof value === 'string' ? value : value && value._, 120);
                        const names = root.name || (root['ui-application'] && root['ui-application'][0].label) || [];
                        let packageId;
                        if (!isWgt) {
                            packageId = result.manifest.$.package;
                        } else {
                            packageId = result.widget['tizen:application'][0].$.package;
                        }
                        // The ID ends up in a shell command on the TV.
                        if (!isValidPackageId(packageId)) throw new Error('The package has an invalid package ID.');
                        return {
                            packageId,
                            isWgt,
                            name: [].concat(names).map(readName).filter(Boolean)[0] || null,
                            version: toText(root.$ && root.$.version, 40) || null,
                            requiredVersion: toText(isWgt ? root['tizen:application'][0].$.required_version : root.$['api-version'], 20) || null,
                            privileges: readPrivileges(root, isWgt)
                        };
                    });
            } else {
                throw new Error('The selected file is not a supported Tizen WGT or TPK package.');
            }
        })
        .catch(error => {
            throw toInstallerError(error, 'PACKAGE_INVALID');
        });
}

module.exports = {
    installPackage,
    uninstallPackage,
    parsePackage
};