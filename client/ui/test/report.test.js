import assert from 'node:assert/strict';
import test from 'node:test';
import { browserName, issueUrl, problemIssue } from '../src/components/alerts/report.js';

const read = url => new URL(url).searchParams;

test('fills in the form and stays short enough for GitHub', () => {
    const log = Array.from({ length: 40 }, (_, index) => `event ${index} ${'"é/'.repeat(60)}`);
    const url = issueUrl({ system: 'Windows 11, version 2.3.0', tv: 'Samsung Q60C & more', details: ['TV: Q60C'], log });
    assert.ok(url.length <= 5500, `${url.length}`);
    const fields = read(url);
    assert.equal(fields.get('template'), 'problem.yml');
    assert.equal(fields.get('tv'), 'Samsung Q60C & more');
    assert.match(fields.get('diagnostics'), /^TV: Q60C\n\nLatest events:\n/);
    assert.ok(fields.get('diagnostics').includes('event 39') && !fields.get('diagnostics').includes('event 0 '));
    assert.ok(!fields.has('title'));
});

test('describes a problem without private details', () => {
    const detail = 'C:\\Users\\Mario\\file.wgt from 192.168.1.14 for mario@example.com';
    const issue = problemIssue({ code: 'INSTALL_FAILED', detail, context: { repo: 'owner/app' } }, 'Not installed');
    const text = read(issueUrl(issue)).toString();
    assert.equal(issue.title, 'Not installed (INSTALL_FAILED)');
    ['Mario', 'mario', '192.168'].forEach(secret => assert.ok(!text.includes(secret), secret));
});

test('names the browser', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
    assert.equal(browserName(chrome), 'Chrome 140');
    assert.equal(browserName(`${chrome} Edg/141.0.0.0`), 'Edge 141');
    assert.equal(browserName('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'), 'Safari 18');
    assert.equal(browserName('Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0'), 'Firefox 130');
});
