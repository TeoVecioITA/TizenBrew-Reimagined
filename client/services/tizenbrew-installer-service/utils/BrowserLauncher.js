"use strict";

const COMMANDS = { darwin: 'open', linux: 'xdg-open' };

/**
 * Whether the packaged app has to open the page itself. On Windows its launcher does that,
 * and from the source code the user opens it.
 */
function shouldOpenBrowser(platform, isPackaged, env) {
    if (env.TBI_OPEN_BROWSER === '0') return false;
    return Boolean(isPackaged && COMMANDS[platform]);
}

/** Resolves with false when there is no browser to open, for example on a computer without a desktop. */
function openBrowser(url, options) {
    const { platform, spawn } = options;
    return new Promise(resolve => {
        if (!COMMANDS[platform]) return resolve(false);
        try {
            const child = spawn(COMMANDS[platform], [url], { stdio: 'ignore', detached: true });
            child.on('error', () => resolve(false));
            child.on('exit', code => resolve(code === 0));
            child.unref();
        } catch (_) { resolve(false); }
    });
}

module.exports = { shouldOpenBrowser, openBrowser };
