// Opens the built page in a real browser, with the real service and a simulated TV: npm run build && npm run test:page
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createBundleLink } from '../../src/components/market/bundleLink.js';
import { openBrowser } from './browser.js';

const require = createRequire(import.meta.url);
const service = '../../../services/tizenbrew-installer-service/test/';
const { createConfig, createWgt, freePort, setUp, writeConfig } = require(`${service}serviceHarness.js`);
const { createFakeTvInfo } = require(`${service}fakeTvInfo.js`);

const languages = fs.readdirSync(new URL('../../src/lang/', import.meta.url)).map(name => name.replace('.json', ''));
const pages = ['desktop', 'marketplace', 'my-apps', 'tools', 'guide'];
const APP = 'Testing001';

const click = text => {
    const wanted = [...document.querySelectorAll('button, a')].filter(item => !item.disabled && (item.innerText.trim() === text || item.getAttribute('aria-label') === text)).pop();
    if (wanted) wanted.click();
    return !!wanted;
};
const shows = text => document.body.innerText.includes(text);
const showsPicture = selector => !!document.querySelector(selector);

// Texts that never got a translation, and content that is wider than the page.
const inspect = () => {
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const names = [];
    while (walker.nextNode()) {
        const text = walker.currentNode.textContent.trim();
        if (/^[a-z][A-Za-z]+(\.[A-Za-z][\w-]*){1,}$/.test(text) && !walker.currentNode.parentElement.closest('code, pre, script, style')) names.push(text);
        if (/\{\{|\$t\(/.test(text) && !walker.currentNode.parentElement.closest('script, style')) names.push(text);
    }
    return { wide, names };
};

function drop(files) {
    const data = new DataTransfer();
    files.forEach(({ name, base64, text }) => data.items.add(new File([base64 ? Uint8Array.from(atob(base64), letter => letter.charCodeAt(0)) : text], name)));
    const event = type => document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
    event('dragover');
    event('drop');
    return true;
}

test('the page works in a browser', async t => {
    const info = createFakeTvInfo({ name: '[TV] Living room', modelName: 'QE55TEST', developerMode: '1', developerIP: '127.0.0.1' });
    const infoPort = await info.listen();
    t.after(() => info.close());
    const { port, home, tv } = await setUp(t, { tizen: '6.0', installed: { [APP]: 'current' } }, {
        TBI_TV_API_PORT: infoPort, TBI_SCAN_HOSTS: '127.0.0.1', TBI_PHONE_PORT: await freePort(), TBI_PHONE_HOST: '127.0.0.1'
    });
    writeConfig(home, createConfig());
    const browser = await openBrowser();
    t.after(() => browser.close());
    const address = page => `http://127.0.0.1:${port}/ui/dist/index.html/${page}`;
    const pictures = process.env.TBI_PICTURES;
    const step = (name, action) => t.test(name, async () => {
        await action();
        if (pictures) await browser.picture(`${pictures}/${name.replace(/\W+/g, '-')}.png`);
        assert.deepEqual(browser.errors.splice(0), []);
    });

    await browser.size(1280, 900);
    await browser.open(address('desktop'));
    await browser.run(() => {
        localStorage.setItem('tizenbrew-language', 'en');
        sessionStorage.setItem('tizenbrew-intro-played', '1');
    });

    await step('every page opens, also on a small screen', async () => {
        for (const width of [1280, 375]) {
            await browser.size(width, 812);
            for (const page of pages) {
                await browser.open(address(page));
                await browser.wait(250);
                assert.deepEqual(await browser.run(inspect), { wide: 0, names: [] }, `${page} at ${width}`);
            }
        }
        await browser.size(1280, 900);
    });

    await step('finds what is wrong with the connection', async () => {
        await browser.open(address('desktop'));
        info.device.developerIP = '192.168.1.99';
        await browser.until(value => {
            const field = document.querySelector('#tv-ip, input[inputmode="decimal"], input');
            if (!field) return false;
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            set.call(field, value);
            field.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
        }, '127.0.0.1');
        await browser.until(click, 'Find the problem with the connection');
        await browser.until(shows, 'The TV expects another computer');
        assert.ok(await browser.run(shows, '192.168.1.99'));
        info.device.developerIP = '127.0.0.1';
        await browser.until(click, 'Check again');
        await browser.until(shows, 'The connection works');
        await browser.until(click, 'Close');
    });

    await step('connects and installs a file that is dropped on the page', async () => {
        await browser.until(click, 'Connect to TV');
        await browser.until(shows, 'Connected');
        await browser.run(drop, [{ name: 'Test.wgt', base64: await createWgt(APP) }]);
        await browser.until(shows, 'Installed');
    });

    await step('lists the app, keeps a note and offers the version that was saved', async () => {
        await browser.open(address('my-apps'));
        await browser.until(shows, 'Test');
        await browser.until(shows, '1.6 MB');
        await browser.until(click, 'Note about Test');
        await browser.until(showsPicture, '#tool-note-text');
        await browser.run(() => {
            const field = document.querySelector('#tool-note-text');
            field.value = 'For the kids';
            field.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await browser.until(click, 'Save');
        await browser.until(() => !document.querySelector('[role=dialog]') && document.body.innerText.includes('For the kids'));
        await browser.until(click, 'Versions of Test');
        await browser.until(shows, 'saved on');
        await browser.until(click, 'Close');
        await browser.until(click, 'Copy from a TV');
        await browser.until(shows, 'connected now');
        await browser.until(click, 'Cancel');
    });

    await step('opens a bundle from a link and from a file', async () => {
        const link = createBundleLink('Weekend', [{ name: 'Some app', repo: 'someone/some-app', packageId: 'SomeApp001' }]);
        await browser.open(address(`marketplace${link.slice(link.indexOf('#'))}`));
        await browser.until(shows, 'Weekend');
        await browser.until(shows, 'Some app');
        assert.equal(await browser.run(() => location.hash), '');
        await browser.until(click, 'Cancel');
        await browser.until(() => !document.querySelector('[role=dialog]'));
        await browser.run(drop, [{ name: 'broken.tbapps', text: 'nothing' }]);
        await browser.until(() => !!document.querySelector('.alert-toasts > *'));
    });

    await step('shows everything about an app', async () => {
        await browser.until(() => {
            const button = document.querySelector('.market-card .market-button:not(.market-button-install)');
            if (button) button.click();
            return !!document.querySelector('.alert-modal .tool-facts');
        });
        await browser.until(showsPicture, '.details-similar button');
        assert.deepEqual((await browser.run(inspect)).names, []);
    });

    await step('the guide remembers the step and what is done', async () => {
        await browser.open(address('guide'));
        await browser.run(() => document.querySelectorAll('.guide-step-link')[2].click());
        await browser.until(() => /^3/.test(document.querySelector('.guide-step-link.is-current').innerText));
        await browser.run(() => document.querySelector('#guide-step-restart .guide-check').click());
        await browser.until(() => document.querySelectorAll('.guide-step-link.is-done').length === 1);
        await browser.open(address('guide'));
        await browser.until(() => {
            const top = document.getElementById('guide-step-restart').getBoundingClientRect().top;
            return top > 0 && top < 200 && !!document.querySelector('#guide-step-restart .guide-check.is-checked');
        });
    });

    await step('fills in the issue on GitHub', async () => {
        await browser.open(address('desktop'));
        await browser.until(() => {
            const link = document.querySelector('a.project-button');
            return !!link && /tv=Samsung/.test(link.href);
        });
        const link = await browser.until(() => {
            if (!window.reported) {
                window.reported = { url: '' };
                window.open = () => ({ location: { replace: url => { window.reported.url = url; } } });
                document.querySelector('a.project-button').click();
            }
            return window.reported.url;
        });
        const fields = new URL(link).searchParams;
        assert.equal(fields.get('template'), 'problem.yml');
        assert.match(fields.get('tv'), /^Samsung \S+/);
        assert.match(fields.get('system'), /version \d+\.\d+\.\d+$/);
        assert.match(fields.get('diagnostics'), /Connection: [\s\S]*Browser: [\s\S]*Latest events:\n./);
        assert.ok(link.length <= 5500, `${link.length} characters`);
    });

    await step('shows the history and lets a phone in', async () => {
        await browser.open(address('tools'));
        await browser.until(shows, 'History');
        await browser.until(selector => !!document.querySelector(selector), '.history-list li');
        await browser.until(click, 'Switch on');
        await browser.until(showsPicture, '.phone-code');
        const { address: phoneAddress, pin } = await browser.run(() => ({ pin: document.querySelector('.phone-pin strong').innerText, address: /http:\S+/.exec(document.querySelector('.phone-access').innerText)[0] }));
        await browser.size(375, 812);
        await browser.open(phoneAddress);
        await browser.run(value => {
            document.querySelector('input').value = value;
            document.querySelector('form').requestSubmit();
        }, pin);
        await browser.until(shows, 'What do you want to install?');
        assert.ok(!await browser.run(shows, 'Save a copy of your certificate'));
        assert.deepEqual(await browser.run(inspect), { wide: 0, names: [] });
        if (pictures) await browser.picture(`${pictures}/phone.png`);
        await browser.size(1280, 900);
        await browser.open(address('tools'));
        await browser.until(shows, '1 phone connected');
        await browser.until(click, 'Switch off');
        await browser.until(() => !document.querySelector('.phone-code'));
    });

    await step('every language fits', async () => {
        for (const language of languages) {
            await browser.run(code => localStorage.setItem('tizenbrew-language', code), language);
            for (const page of ['desktop', 'tools']) {
                await browser.size(375, 812);
                await browser.open(address(page));
                await browser.wait(200);
                assert.deepEqual(await browser.run(inspect), { wide: 0, names: [] }, `${page} in ${language}`);
            }
        }
    });

    assert.ok(tv);
});
