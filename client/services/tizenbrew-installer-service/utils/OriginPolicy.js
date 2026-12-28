"use strict";

const url = require('url');

// Browsers always send the page's origin, so this keeps other websites from driving the installer.
// The packaged TV app has the origin "null" or a non-http one. On a computer those come from sandboxed iframes,
// local files and extensions instead, so they are refused there.
function isAllowedOrigin(origin, host, isTV) {
    if (!origin) return true;
    if (!/^https?:/i.test(origin)) return Boolean(isTV);
    const parsed = url.parse(String(origin).toLowerCase());
    const hostname = (parsed.hostname || '').replace(/^\[|\]$/g, '');
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
    // Only a literal IP: a foreign domain pointed at this machine (DNS rebinding) would also match its own Host header.
    const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
    return Boolean(isIpv4 && host && parsed.host === String(host).toLowerCase());
}

module.exports = { isAllowedOrigin };
