
const AdbPacket = require('adbhost/lib/packet.js');
const commands = AdbPacket.commands;
const allocBuffer = size => Buffer.alloc ? Buffer.alloc(size) : new Buffer(size);
const fromBuffer = value => Buffer.from ? Buffer.from(value) : new Buffer(value);

module.exports = function (adb, filePath, data, cb) {
    const shell = adb.createStream('sync:');
    let completed = false;
    const finish = (error) => {
        if (completed) return;
        completed = true;
        clearInterval(interval);
        clearTimeout(timeout);
        shell.removeListener('error', onError);
        shell.removeListener('close', onClose);
        if (error) cb(error);
        else cb(null);
    };
    const onError = error => finish(error);
    const onClose = () => finish(new Error('ADB file-transfer stream closed before sending completed.'));
    const timeout = setTimeout(() => finish(new Error('Timed out waiting for the TV file-transfer stream.')), 10000);
    const interval = setInterval(() => {
        if (shell._remoteId === -1) return;
        clearInterval(interval);
        try {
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
            finish();
        } catch (error) {
            finish(error);
        }
    }, 100);
    shell.on('error', onError);
    shell.on('close', onClose);
}
