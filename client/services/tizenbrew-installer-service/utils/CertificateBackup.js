"use strict";

const { createCipheriv, createDecipheriv, pbkdf2, randomBytes } = require('crypto');
const forge = require('node-forge');

const FORMAT = 'tizenbrew-certificate-backup';
const VERSION = 1;
const ITERATIONS = 600000;
const MAX_ITERATIONS = 5000000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_FILE_SIZE = 1024 * 1024;

function backupError(code, message) {
    const error = new Error(message);
    error.backupCode = code;
    return error;
}

function deriveKey(password, salt, iterations) {
    return new Promise((resolve, reject) => {
        // The same password typed on another system may use another form of its accented letters.
        pbkdf2(String(password).normalize('NFC'), salt, iterations, 32, 'sha256', (error, key) => error ? reject(error) : resolve(key));
    });
}

// The certificates in a PKCS#12 file. Throws when the password is not the right one.
function readCertificates(encoded, password) {
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(encoded)), false, password);
    const getBags = type => p12.getBags({ bagType: type })[type] || [];
    if (!getBags(forge.pki.oids.pkcs8ShroudedKeyBag).length) throw new Error('The file has no private key.');
    return getBags(forge.pki.oids.certBag).map(bag => bag.cert).filter(Boolean);
}

// The first of the dates on which one of the two certificates stops working, or null.
function readExpiry(config) {
    try {
        const ends = [config.authorCert, config.distributorCert]
            .map(encoded => readCertificates(encoded, config.password)[0].validity.notAfter.getTime());
        return new Date(Math.min(ends[0], ends[1])).toISOString();
    } catch (_) {
        return null;
    }
}

/** Returns the text of a file that can only be read with the password. */
async function createBackup(config, password) {
    if (!config.authorCert || !config.distributorCert || !config.password) throw backupError('NO_CERTIFICATE', 'There is no certificate to back up.');
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) throw backupError('PASSWORD_SHORT', `The password needs ${MIN_PASSWORD_LENGTH} characters.`);
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', await deriveKey(password, salt, ITERATIONS), iv);
    cipher.setAAD(Buffer.from(`${FORMAT}:${VERSION}`));
    const content = JSON.stringify({
        authorCert: config.authorCert,
        distributorCert: config.distributorCert,
        password: config.password,
        authorReused: Boolean(config.authorReused),
        authorRejected: Boolean(config.authorRejected)
    });
    const data = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()]);
    return JSON.stringify({
        format: FORMAT,
        version: VERSION,
        createdAt: new Date().toISOString(),
        kdf: { name: 'pbkdf2-sha256', iterations: ITERATIONS, salt: salt.toString('base64') },
        cipher: { name: 'aes-256-gcm', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64') },
        data: data.toString('base64')
    }, null, 2);
}

/** Returns the certificates of a backup, checked to be complete and usable. */
async function openBackup(text, password) {
    const invalid = () => backupError('FILE_INVALID', 'This is not a certificate backup.');
    if (typeof text !== 'string' || text.length > MAX_FILE_SIZE) throw invalid();
    let backup;
    try { backup = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (_) { throw invalid(); }
    if (!backup || backup.format !== FORMAT) throw invalid();
    if (backup.version !== VERSION) throw backupError('FILE_TOO_NEW', 'The backup was made by a newer version.');

    const { kdf, cipher } = backup;
    if (!kdf || !cipher || kdf.name !== 'pbkdf2-sha256' || cipher.name !== 'aes-256-gcm') throw invalid();
    if (!(kdf.iterations >= 1 && kdf.iterations <= MAX_ITERATIONS && kdf.iterations % 1 === 0)) throw invalid();
    if ([kdf.salt, cipher.iv, cipher.tag, backup.data].some(value => typeof value !== 'string')) throw invalid();
    const iv = Buffer.from(cipher.iv, 'base64');
    const tag = Buffer.from(cipher.tag, 'base64');
    if (iv.length !== 12 || tag.length !== 16) throw invalid();

    const key = await deriveKey(typeof password === 'string' ? password : '', Buffer.from(kdf.salt, 'base64'), kdf.iterations);
    let content;
    try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAAD(Buffer.from(`${FORMAT}:${VERSION}`));
        decipher.setAuthTag(tag);
        content = Buffer.concat([decipher.update(Buffer.from(backup.data, 'base64')), decipher.final()]).toString('utf8');
    } catch (_) {
        // A wrong password and a damaged file look the same from here.
        throw backupError('PASSWORD_WRONG', 'The password is wrong or the file is damaged.');
    }
    try {
        const config = JSON.parse(content);
        [config.authorCert, config.distributorCert].forEach(encoded => {
            if (!readCertificates(encoded, config.password).length) throw invalid();
        });
        return {
            authorCert: config.authorCert,
            distributorCert: config.distributorCert,
            password: config.password,
            authorReused: config.authorReused === true,
            authorRejected: config.authorRejected === true
        };
    } catch (_) {
        throw invalid();
    }
}

module.exports = { createBackup, openBackup, readExpiry, MIN_PASSWORD_LENGTH };
