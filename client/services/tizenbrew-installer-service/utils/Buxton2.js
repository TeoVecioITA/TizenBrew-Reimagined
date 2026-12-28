const { execSync } = require('child_process');
const { runCommand, outputToText } = require('./AdbShell.js');

function getValue(valueName) {
    const cmd = execSync(`buxton2ctl get system ${valueName}`, { encoding: 'utf8' });
    const value = cmd.split(':')[1].trim();
    return value;
}

function setValue(valueName, type, value) {
    execSync(`buxton2ctl set-${type} system ${valueName} ${value}`, { encoding: 'utf8' });
}

function getDuid(adbClient, isTV) {
    return runCommand(adbClient, 'shell:0 getduid', {
        timeoutMs: 15000,
        settleAfter: output => outputToText(output).trim() ? 300 : null
    }).then(result => {
        if (adbClient._stream && isTV) {
            adbClient._stream.removeAllListeners('connect');
            adbClient._stream.removeAllListeners('error');
            adbClient._stream.removeAllListeners('close');
            adbClient._stream.end();
            adbClient._stream.destroy();
            adbClient._stream = null;
        }
        const duid = outputToText(result.output).trim();
        if (!duid) throw new Error('The TV did not return its device ID (DUID).');
        return duid;
    });
}

module.exports = {
    getValue,
    setValue,
    getDuid
};