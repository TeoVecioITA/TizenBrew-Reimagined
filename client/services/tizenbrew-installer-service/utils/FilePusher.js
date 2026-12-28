
const AdbPacket = require('adbhost/lib/packet.js');
const { createInstallerError, isInstallerError } = require('./InstallerError.js');
const commands = AdbPacket.commands;
const allocBuffer = size => Buffer.alloc ? Buffer.alloc(size) : new Buffer(size);
// Buffer.alloc is checked on purpose: before Node 4.5 Buffer.from exists but is Uint8Array.from.
const fromBuffer = value => Buffer.alloc ? Buffer.from(value) : new Buffer(value);

const OPEN_TIMEOUT = 10000;
const STALL_TIMEOUT = 30000;
// If the TV never confirms the file, the transfer counts as done, as it did before confirmations were read.
const CONFIRMATION_TIMEOUT = 5000;

// Reads the sync replies: 'STAT' (16 bytes), 'OKAY' (8 bytes), 'FAIL' + length + message.
function readReply(buffer) {
    let offset = 0;
    while (buffer.length - offset >= 8) {
        const id = buffer.toString('ascii', offset, offset + 4);
        if (id === 'OKAY') return { ok: true };
        if (id === 'FAIL') return { ok: false, message: buffer.toString('utf8', offset + 8, offset + 8 + buffer.readUInt32LE(offset + 4)) };
        if (id !== 'STAT') return null;
        offset += 16;
    }
    return null;
}

module.exports = function (adb, filePath, data, cb) {
    const socket = adb && adb._stream;
    if (!socket || socket.destroyed) {
        cb(createInstallerError('TV_CONNECTION_LOST', 'The ADB connection to the TV is closed.'));
        return;
    }

    const shell = adb.createStream('sync:');
    let completed = false;
    let sent = false;
    let received = allocBuffer(0);
    let pendingBytes = -1;
    let lastProgress = Date.now();

    const finish = (error) => {
        if (completed) return;
        completed = true;
        clearInterval(interval);
        shell.removeListener('data', onData);
        shell.removeListener('error', onError);
        shell.removeListener('finish', onClose);
        shell.removeListener('close', onClose);
        shell.on('error', () => { });
        socket.removeListener('close', onSocketClose);
        if (!error) cb(null);
        else cb(isInstallerError(error) ? error : createInstallerError('FILE_TRANSFER_FAILED', error.message || error));
    };
    const onData = (chunk) => {
        received = Buffer.concat([received, chunk]);
        const reply = readReply(received);
        if (!reply) return;
        if (reply.ok) finish();
        else finish(createInstallerError(/no space/i.test(reply.message) ? 'TV_STORAGE_FULL' : 'FILE_TRANSFER_FAILED', `The TV rejected the file: ${reply.message}`));
    };
    const onError = error => finish(error);
    const onClose = () => {
        if (!sent) finish(new Error('ADB file-transfer stream closed before sending completed.'));
        else setTimeout(finish, 20);
    };
    const onSocketClose = () => finish(createInstallerError('TV_CONNECTION_LOST', 'The TV closed the ADB connection during the file transfer.'));

    const send = () => {
        const statBuffer = allocBuffer(8);
        statBuffer.write('STAT', 0);
        statBuffer.writeUInt32LE(Buffer.byteLength(filePath), 4);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, statBuffer);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, fromBuffer(filePath));

        const sendBuffer = allocBuffer(8);
        sendBuffer.writeUInt32LE(0x444E4553, 0);
        sendBuffer.writeUInt32LE(Buffer.byteLength(filePath) + 6, 4);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, sendBuffer);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, fromBuffer(`${filePath},33261`));

        for (let i = 0; i < data.length; i += 1420) {
            const chunk = data.slice(i, i + 1420);
            const buffer = allocBuffer(8 + chunk.length);
            buffer.write('DATA', 0);
            buffer.writeUInt32LE(chunk.length, 4);
            chunk.copy(buffer, 8);
            adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, buffer);
        }

        const doneData = allocBuffer(8);
        doneData.write('DONE', 0);
        doneData.writeUInt32LE(0x15f2b865, 4);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, doneData);
        const quitData = allocBuffer(8);
        quitData.write('QUIT', 0);
        adb._writePacket(commands.WRTE, shell._localId, shell._remoteId, quitData);
    };

    const interval = setInterval(() => {
        const idleFor = Date.now() - lastProgress;
        if (!sent) {
            if (shell._remoteId === -1) {
                if (idleFor > OPEN_TIMEOUT) finish(new Error('Timed out waiting for the TV file-transfer stream.'));
                return;
            }
            try { send(); }
            catch (error) { finish(error); return; }
            sent = true;
            lastProgress = Date.now();
            return;
        }
        const pending = socket._writableState ? socket._writableState.length : 0;
        if (pending !== pendingBytes) {
            pendingBytes = pending;
            lastProgress = Date.now();
        } else if (pending === 0 && idleFor > CONFIRMATION_TIMEOUT) finish();
        else if (pending > 0 && idleFor > STALL_TIMEOUT) finish(new Error('The TV stopped accepting data during the file transfer.'));
    }, 100);
    shell.on('data', onData);
    shell.on('error', onError);
    shell.on('finish', onClose);
    shell.on('close', onClose);
    socket.on('close', onSocketClose);
}
