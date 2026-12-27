const fs = require('fs');
const path = require('path');

const replacements = [
    ['node_modules/whatwg-url/lib/url-state-machine.js', /require\(["']punycode["']\)/g],
    ['node_modules/tr46/index.js', /require\(["']punycode["']\)/g]
];

for (const [relativePath, pattern] of replacements) {
    const filePath = path.join(__dirname, '..', relativePath);
    const source = fs.readFileSync(filePath, 'utf8');
    const updated = source.replace(pattern, "require('punycode/')");
    if (updated === source && !source.includes("require('punycode/')")) {
        throw new Error(`Could not apply the punycode compatibility fix to ${relativePath}.`);
    }
    if (updated !== source) fs.writeFileSync(filePath, updated, 'utf8');
}

const packetPath = path.join(__dirname, '..', 'node_modules/adbhost/lib/packet.js');
const packetSource = fs.readFileSync(packetPath, 'utf8');
if (!packetSource.includes('function createBuffer(value, encoding)')) {
    const patchedPacket = packetSource
        .replace('var commands = {};', `var commands = {};
function createBuffer(value, encoding) {
   if (typeof value === 'number') return Buffer.alloc ? Buffer.alloc(value) : new Buffer(value);
   return Buffer.from ? Buffer.from(value, encoding) : new Buffer(value, encoding);
}`)
        .replace('Buffer(command)', 'createBuffer(command)')
        .replace('new Buffer(data.length + 1)', 'createBuffer(data.length + 1)')
        .replace('new Buffer(24 + dataLength)', 'createBuffer(24 + dataLength)')
        .replace('Buffer(4)', 'createBuffer(4)');
    if (patchedPacket === packetSource || !patchedPacket.includes('createBuffer(command)')) {
        throw new Error('Could not apply the Buffer compatibility fix to adbhost.');
    }
    fs.writeFileSync(packetPath, patchedPacket, 'utf8');
}
