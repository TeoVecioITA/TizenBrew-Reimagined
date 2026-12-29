"use strict";

const tls = require('tls');
const { X509Certificate } = require('crypto');

// Samsung let the certificate of this server expire once. Without an exception nobody could sign in then.
const LENIENT_HOST = 'svdca.samsungqbe.com';

// An expired certificate hides every other problem with it, so its signatures are followed here up to a known authority.
function isSignedByAuthority(peer, authorities) {
    const known = authorities.map(text => { try { return new X509Certificate(text); } catch (_) { return null; } }).filter(Boolean);
    const isIssuer = (certificate, issuer) => issuer.ca && certificate.checkIssued(issuer) && certificate.verify(issuer.publicKey);
    let current = peer;
    for (let depth = 0; current && current.raw && depth < 6; depth++) {
        const certificate = new X509Certificate(current.raw);
        if (known.some(authority => isIssuer(certificate, authority))) return true;
        const next = current.issuerCertificate;
        if (!next || next === current || !next.raw || !isIssuer(certificate, new X509Certificate(next.raw))) return false;
        current = next;
    }
    return false;
}

function listAuthorities(options) {
    if (options.ca) return [].concat(options.ca);
    try { return tls.getCACertificates('default'); } catch (_) { return tls.rootCertificates; }
}

/**
 * Accepts an expired certificate of Samsung's server for the time of one job. Everything else about that certificate
 * is still checked, and every other server is not affected.
 */
function acceptExpired(options, connect, host) {
    const socket = connect(Object.assign({}, options, { rejectUnauthorized: false }));
    socket.prependOnceListener('secureConnect', () => {
        const { authorizationError } = socket;
        const problem = authorizationError ? String(authorizationError.code || authorizationError) : null;
        const peer = socket.getPeerCertificate(true);
        const wrongName = tls.checkServerIdentity(host, peer);
        const isReal = !problem || problem === 'CERT_HAS_EXPIRED' && isSignedByAuthority(peer, listAuthorities(options));
        if (!isReal || wrongName) socket.destroy(new Error(`The server ${host} is not the real one: ${wrongName ? wrongName.message : problem}`));
    });
    return socket;
}

let original = null;
let users = 0;

async function withExpiredCertificate(job, host) {
    const lenientHost = host || LENIENT_HOST;
    if (!original) {
        original = tls.connect;
        tls.connect = function (options) {
            const isLenient = users > 0 && options && typeof options === 'object' && (options.servername || options.host) === lenientHost;
            return isLenient ? acceptExpired(options, changed => original.call(tls, changed), lenientHost) : original.apply(tls, arguments);
        };
    }
    users += 1;
    try { return await job(); }
    finally {
        users -= 1;
        if (!users) {
            tls.connect = original;
            original = null;
        }
    }
}

/** Companies and antivirus programs that look into the traffic have their own certificate in the system. */
function trustSystemCertificates() {
    try { tls.setDefaultCACertificates(tls.getCACertificates('bundled').concat(tls.getCACertificates('system'))); } catch (_) { }
}

const isExpired = error => /certificate has expired|CERT_HAS_EXPIRED/i.test(`${error && error.code} ${error && error.message}`);

module.exports = { withExpiredCertificate, trustSystemCertificates, isExpired };
