"use strict";

// The key that signs the Apps2Samsung catalog. It is part of the code on purpose and must never be downloaded at
// run time. Copy of spec/official-catalog.pem in github.com/Apps2Samsung/tizen-community-packages.
const MARKETPLACE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAuSxPAaQONXHVJJ2gsndQ
IHyTpG1CZP9lScSqCXFQad0h+m5xFtQ03mKGk67am7X5P7+SzOSPEBp+XIFjVOEe
EfeLtm/+kX4M96CpgjtZLiuKa2EYd/1OFt9+ZYFaVUaJlprpQieLLFXpeENiG6MX
AVbB8UCMkIGJz+eigeIkYU7HYO+9+HUS9oTvqeKoXZVUnDSNHYTCVWmzprIbXgLO
va/bsHLXhGBl3IeNbfkC1nsHZjbcNxSFw6E+DLWv+2uZGM2Avx9vgYrMjgmbIyXc
spu4wGJBs4p33lKCFltwXSuDrN8KBiLluK9pjXYLaOgzUhrKN0yzdAZewhXDD5tK
zBUROgMjMDa+gc4CE0zmEfcbZ/mQU1FNt+y/TVig4tt86x7UoOyW+mLub58tOC/b
eLANPPgLtNE+IOKOaaY3Y/4u9epiwPbYZR6lXo2T5NvDQjwSrOQ9l+I8imhrhupy
bY4CTb76QMVny2rt5cQXnHasIhZkf6oi5m8KrePWCGVHAgMBAAE=
-----END PUBLIC KEY-----
`;

// SHA-256 of the DER public key, as published in docs/catalog.md of the same repository.
const MARKETPLACE_KEY_FINGERPRINT = 'b4def3a962e321e60663a96f6c31b21e29151dca4caf1e223193b9a005c0cbd6';

module.exports = {
    MARKETPLACE_PUBLIC_KEY,
    MARKETPLACE_KEY_FINGERPRINT
};
