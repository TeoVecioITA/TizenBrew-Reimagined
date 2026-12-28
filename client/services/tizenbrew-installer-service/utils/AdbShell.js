"use strict";

const { createInstallerError } = require('./InstallerError.js');

/**
 * Runs one ADB service and collects its output.
 *
 * adbhost only calls end() on its stream when the TV closes it, which emits 'finish' but never 'end' or 'close',
 * and it does not tell open streams when the socket dies. Both cases are handled here.
 *
 * settleAfter(output) may return how many milliseconds to wait for more output before the result is final;
 * null keeps waiting. timeoutMs counts from the last received data.
 */
function runCommand(adbClient, service, options) {
    const timeoutMs = options.timeoutMs;
    const settleAfter = options.settleAfter || (() => null);
    return new Promise((resolve, reject) => {
        const socket = adbClient && adbClient._stream;
        if (!socket || socket.destroyed) {
            reject(createInstallerError('TV_CONNECTION_LOST', 'The ADB connection to the TV is closed.'));
            return;
        }

        const stream = adbClient.createStream(service);
        const chunks = [];
        let timer = null;
        let closeTimer = null;
        let settling = false;
        let settled = false;

        const cleanUp = () => {
            settled = true;
            clearTimeout(timer);
            clearTimeout(closeTimer);
            stream.removeListener('data', onData);
            stream.removeListener('error', onError);
            ['finish', 'end', 'close'].forEach(name => stream.removeListener(name, onStreamEnd));
            stream.on('error', () => { });
            socket.removeListener('close', onSocketClose);
        };
        const finish = (reason) => {
            if (settled) return;
            cleanUp();
            resolve({ output: Buffer.concat(chunks), reason });
        };
        const fail = (error) => {
            if (settled) return;
            cleanUp();
            reject(error);
        };
        const arm = (delay, reason) => {
            clearTimeout(timer);
            timer = setTimeout(() => finish(reason), delay);
        };
        const onData = (chunk) => {
            chunks.push(chunk);
            const delay = settleAfter(Buffer.concat(chunks));
            settling = delay !== null;
            if (delay === 0) finish('complete');
            else if (settling) arm(delay, 'complete');
            else arm(timeoutMs, 'timeout');
        };
        const onError = error => fail(createInstallerError('TV_CONNECTION_LOST', `ADB stream error: ${error && error.message ? error.message : error}`));
        // Data that arrived together with the close is still being delivered.
        const onStreamEnd = () => {
            if (!closeTimer) closeTimer = setTimeout(() => finish('closed'), 20);
        };
        const onSocketClose = () => {
            if (settling || closeTimer) finish('complete');
            else fail(createInstallerError('TV_CONNECTION_LOST', `The TV closed the ADB connection while running "${service.split(' ').slice(0, 2).join(' ')}".`));
        };

        stream.on('data', onData);
        stream.on('error', onError);
        ['finish', 'end', 'close'].forEach(name => stream.on(name, onStreamEnd));
        socket.on('close', onSocketClose);
        arm(timeoutMs, 'timeout');
    });
}

function outputToText(output) {
    return output.toString('utf8').replace(/\0/g, '');
}

module.exports = { runCommand, outputToText };
