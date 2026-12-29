const { Signature, SamsungCertificateCreator } = require('tizen')
const { getDuid } = require('./Buxton2.js');
const { withExpiredCertificate, isExpired } = require('./SecureConnections.js');
const { createInstallerError, redact } = require('./InstallerError.js');
const forge = require('node-forge');
const JSZip = require('jszip');

// More TVs than anybody has at home, so that the request stays short.
const MAX_DUIDS = 10;

/**
 * Returns the stored author certificate and its password if they can sign new packages, otherwise null.
 * Apps can only be updated with the author certificate they were installed with, so it is kept while it works.
 */
function findReusableAuthor(config) {
    if (!config.authorCert || !config.password || config.authorRejected) return null;
    try {
        const der = forge.util.decode64(config.authorCert);
        const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), false, config.password);
        const getBags = type => p12.getBags({ bagType: type })[type] || [];
        const keyBag = getBags(forge.pki.oids.pkcs8ShroudedKeyBag)[0];
        const now = new Date();
        const isUsable = getBags(forge.pki.oids.certBag).some(bag => bag.cert
            && bag.cert.publicKey.n && bag.cert.publicKey.n.equals(keyBag.key.n)
            && bag.cert.validity.notBefore <= now && bag.cert.validity.notAfter > now);
        return isUsable ? { authorCert: der, password: config.password } : null;
    } catch (_) {
        return null;
    }
}

// The steps of SamsungCertificateCreator.createCertificate without those for the author certificate.
async function createWithExistingAuthor(authorInfo, accessInfo, duids, author) {
    const creator = new SamsungCertificateCreator();
    const info = Object.assign({}, authorInfo, { password: author.password });
    await creator._downloadVDCertificates();
    const request = creator._generateDistributorCert(info, duids);
    const distributorXML = await creator._fetchDistributorCert(accessInfo, info, request);
    const certificate = await creator._fetchDistributorCert(accessInfo, info, request);
    return {
        authorCert: author.authorCert,
        distributorCert: await creator._generateDistributorPKCS12(request, certificate, info),
        distributorXML,
        password: author.password,
        authorReused: true
    };
}

/** `otherDuids` are the device IDs of the other TVs of the user, so that one certificate works on all of them. */
function createSamsungCertificate(authorInfo, accessInfo, adbClient, isTV, reusableAuthor, otherDuids) {
    return getDuid(adbClient, isTV)
        .then(duid => {
            const duids = [duid].concat((otherDuids || []).filter(other => other !== duid)).slice(0, MAX_DUIDS);
            const create = () => reusableAuthor ? createWithExistingAuthor(authorInfo, accessInfo, duids, reusableAuthor)
                : new SamsungCertificateCreator().createCertificate(authorInfo, accessInfo, duids)
                    .then(certificate => Object.assign({ password: authorInfo.password, authorReused: false }, certificate));
            return create().catch(error => {
                if (!isExpired(error)) throw error;
                return withExpiredCertificate(create);
            }).then(certificate => Object.assign({ duids }, certificate));
        })
        .catch(error => {
            throw createInstallerError('CERTIFICATE_CREATE_FAILED', redact(`Samsung Certificate Creation Error: ${error.message}`));
        });
}

function resignPackage(certificates, packageBuffer) {
    return new Promise(async (resolve, reject) => {
        try {
            const zip = await JSZip.loadAsync(packageBuffer);
            const files = await Promise.all(
                Object.keys(zip.files).map(async (filename) => {
                    const file = zip.files[filename];
                    if (file.dir) return null;
                    if (file.name.includes('signature') && file.name.endsWith('.xml')) return null;
                    const data = await file.async('nodebuffer');
                    return {
                        uri: encodeURIComponent(filename),
                        data
                    };
                })
            );

            const filteredFiles = files.filter(file => file !== null);

            const p12Asn1 = forge.asn1.fromDer(certificates.distributorCert);
            const distributorP12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, certificates.password);
            const p12Asn1Author = forge.asn1.fromDer(certificates.authorCert);
            const authorP12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1Author, false, certificates.password);

            const AuthorSignature = new Signature('AuthorSignature', filteredFiles);
            const filesAuthor = await AuthorSignature.sign(authorP12);
            const DistributorSignature = new Signature('DistributorSignature', filesAuthor);
            const signedFiles = await DistributorSignature.sign(distributorP12);

            // Create a new zip
            const newZip = new JSZip();
            for (const file of signedFiles) {
                newZip.file(decodeURIComponent(file.uri), file.data);
            }

            resolve(await newZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
        } catch (error) {
            reject(createInstallerError('SIGNING_FAILED', `Resigning Package Error: ${error.message}`));
        }
    });
}

module.exports = { createSamsungCertificate, findReusableAuthor, resignPackage };