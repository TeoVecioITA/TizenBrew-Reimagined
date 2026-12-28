"use strict";

/**
 * Preloaded into the service (node --require) so that certificates are made here instead of by Samsung.
 * Prints one "STUB" line per request that would have gone to Samsung.
 * STUB_DELAY is how long the distributor request takes in ms; "never" does not answer.
 */

const Module = require('module');
const forge = require('node-forge');

function createP12(name, password) {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const certificate = forge.pki.createCertificate();
    certificate.publicKey = keys.publicKey;
    certificate.serialNumber = '01';
    certificate.validity.notAfter.setFullYear(certificate.validity.notBefore.getFullYear() + 1);
    certificate.setSubject([{ name: 'commonName', value: name }]);
    certificate.setIssuer([{ name: 'commonName', value: name }]);
    certificate.sign(keys.privateKey, forge.md.sha512.create());
    // The signer expects the certificate and its issuer.
    const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [certificate, certificate], password);
    return forge.asn1.toDer(p12).getBytes();
}

class SamsungCertificateCreator {
    async _downloadVDCertificates() { }

    _generateDistributorCert(authorInfo, duids) {
        return { duids };
    }

    async _fetchDistributorCert(accessInfo, authorInfo, request) {
        console.log(`STUB distributor ${request.duids}`);
        if (process.env.STUB_DELAY === 'never') await new Promise(() => { });
        if (process.env.STUB_DELAY) await new Promise(resolve => setTimeout(resolve, Number(process.env.STUB_DELAY)));
        return '<profile/>';
    }

    _generateDistributorPKCS12(request, certificate, authorInfo) {
        return createP12('Distributor', authorInfo.password);
    }

    async createCertificate(authorInfo, accessInfo, duids) {
        console.log('STUB author');
        const request = this._generateDistributorCert(authorInfo, duids);
        const distributorXML = await this._fetchDistributorCert(accessInfo, authorInfo, request);
        return { authorCert: createP12('Author', authorInfo.password), distributorCert: this._generateDistributorPKCS12(request, null, authorInfo), distributorXML };
    }
}

module.exports = { createP12 };

if (require.main !== module && process.env.STUB_TIZEN) {
    const load = Module._load;
    Module._load = function (id) {
        const loaded = load.apply(this, arguments);
        return id === 'tizen' ? Object.assign({}, loaded, { SamsungCertificateCreator }) : loaded;
    };
}
