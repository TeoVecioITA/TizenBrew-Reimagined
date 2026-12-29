"use strict";

const MAX_SIZE = 64 * 1024;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function readTag(xml, name) {
    const match = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml);
    return match ? match[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => ENTITIES[entity]).trim() : '';
}

/**
 * Whether Sunshine, Apollo or Vibepollo is running on this computer. All of them answer on the same port, and tell the
 * name under which the TV shows this computer.
 */
function findGameHost(options) {
    return options.request(`http://127.0.0.1:${options.port}/serverinfo`, 2500, MAX_SIZE)
        .then(response => response.buffer())
        .then(body => {
            const xml = body.toString('utf8');
            if (!/<root[\s>]/.test(xml) || !readTag(xml, 'GfeVersion')) return { isRunning: false, name: null };
            return { isRunning: true, name: options.toText(readTag(xml, 'hostname'), 60) || null };
        }, () => ({ isRunning: false, name: null }));
}

module.exports = { findGameHost };
