// Draws the pictures of the guide and saves them as src/assets/guide/<name>.webp: npm run draw-guide [name…]
// Run it on Windows, where the font of the drawings (Segoe UI) is installed.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openBrowser } from '../../test/page/browser.js';
import * as menus from './menus.js';
import * as pages from './pages.js';
import * as screens from './screens.js';

const here = file => fileURLToPath(new URL(file, import.meta.url));
const mark = fs.readFileSync(here('../../src/assets/tizenbrew.svg'), 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '');
const pictures = { home: 'home', 'app-settings': 'appSettings', 'settings-page': 'settingsPage', remote: 'remote', keypad: 'keypad', 'host-pc': 'hostPc', 'host-local': 'hostLocal', power: 'power', logo: 'logo', 'menu-settings': 'settings', 'menu-connections': 'connections', 'menu-network': 'network', 'menu-network-status': 'networkStatus', 'menu-ip-settings': 'ipSettings', 'sign-in': 'signIn', 'page-black': 'blackPage', 'page-finished': 'finished' };
const drawings = { ...screens, ...menus, ...pages };
const wanted = process.argv.slice(2);
const folder = here('../../src/assets/guide/');
fs.mkdirSync(folder, { recursive: true });

const browser = await openBrowser();
try {
    for (const [name, screen] of Object.entries(pictures)) {
        if (wanted.length && !wanted.includes(name)) continue;
        const { size: [width, height], view = `0 0 ${width} ${height}`, art, clear } = drawings[screen](mark);
        await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        // The menus and the windows of the browser have nothing behind them.
        await browser.send('Emulation.setDefaultBackgroundColorOverride', clear ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
        const { frameTree } = await browser.send('Page.getFrameTree');
        await browser.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><style>body{margin:0;overflow:hidden}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${view}">${art}</svg>` });
        await browser.wait(150);
        const { data } = await browser.send('Page.captureScreenshot', { format: 'webp', quality: 88 });
        fs.writeFileSync(`${folder}${name}.webp`, Buffer.from(data, 'base64'));
        console.log(`${name}.webp ${width}x${height} ${Math.round(data.length * 0.75 / 1024)} KB`);
    }
} finally {
    await browser.close();
}
