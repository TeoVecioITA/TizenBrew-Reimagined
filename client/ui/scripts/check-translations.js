// Compares every language in src/lang with en.json. Run it with: npm run check-translations
// Errors would show something wrong in the app. Missing texts are only warnings, because the app shows them in English.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = process.argv[2] || fileURLToPath(new URL('../src/lang', import.meta.url));
const repository = process.env.GITHUB_WORKSPACE || process.cwd();
const onGitHub = process.env.GITHUB_ACTIONS === 'true';
const pluralEnding = /_(zero|one|two|few|many|other)$/;
const list = items => items.map(item => `"${item}"`).join(', ');

function flatten(value, path = '', texts = new Map()) {
    if (value !== null && typeof value === 'object') {
        Object.keys(value).forEach(key => flatten(value[key], path ? `${path}.${key}` : key, texts));
    } else texts.set(path, value);
    return texts;
}

const unique = items => [...new Set(items || [])].sort();
const placeholders = text => unique(text.match(/\{\{.*?\}\}|\$t\(.*?\)/g));

// Web addresses, IP addresses and package names have to stay the same: people copy them, or open them.
function addresses(text) {
    const pattern = /https?:\/\/[^\s"'<>()«»“”„]+|\b\d{1,3}(?:\.\d{1,3}){3}\b|@[\w-]+\/[\w-]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|gg|dev|app|site|me|co|it|ru|xyz|info)\b(?:\/[^\s"'<>()«»“”„]*)?/gi;
    return unique((text.match(pattern) || []).map(address => address.replace(/[.,;:!?]+$/, '')));
}

// The plural forms that the language uses for the numbers in the app.
function pluralForms(code) {
    const rules = new Intl.PluralRules(code);
    return unique(Array.from({ length: 201 }, (_, number) => rules.select(number)));
}

function readTexts(file) {
    const source = readFileSync(join(folder, file), 'utf8').replace(/^\uFEFF/, '');
    return { source, texts: flatten(JSON.parse(source)) };
}

function lineOf(source, path, value) {
    const entry = `${JSON.stringify(path.split('.').pop())}:${JSON.stringify(value)}`;
    const index = source.split('\n').findIndex(line => line.replace(/"\s*:\s*/, '":').includes(entry));
    return index < 0 ? undefined : index + 1;
}

function check(file, english) {
    const problems = [];
    const code = file.replace(/\.json$/, '');
    const report = (level, message, line) => problems.push({ level, message, line });

    let canonical;
    try { [canonical] = Intl.getCanonicalLocales(code); } catch (_) { }
    if (canonical !== code || !/^[a-z]{2,3}(-|$)/.test(code)) {
        report('error', `"${file}" is not a language code. Use a name such as de.json, or pt-BR.json for a regional version.`);
        return { problems };
    }

    let source, texts;
    try {
        ({ source, texts } = readTexts(file));
    } catch (error) {
        report('error', `The file is not valid JSON, often because of a missing comma or quotation mark. ${error.message}`, Number((/line (\d+)/.exec(error.message) || [])[1]) || undefined);
        return { problems };
    }

    const isCredit = path => path.startsWith('__contributors');
    const forms = pluralForms(code);
    const plurals = unique([...english.keys()].filter(path => pluralEnding.test(path)).map(path => path.replace(pluralEnding, '')));
    const expected = [...english.keys()].filter(path => !isCredit(path) && !pluralEnding.test(path));
    plurals.forEach(path => forms.forEach(form => expected.push(`${path}_${form}`)));

    for (const [path, text] of texts) {
        if (isCredit(path)) continue;
        const line = lineOf(source, path, text);
        const plural = pluralEnding.test(path) && plurals.includes(path.replace(pluralEnding, ''));
        const original = english.get(path) ?? (plural ? english.get(path.replace(pluralEnding, '_other')) : undefined);
        if (original === undefined) {
            report('error', `${path} is not in en.json. Only translate the text on the right, not the name on the left.`, line);
            continue;
        }
        if (typeof text !== 'string') {
            report('error', `${path} has to be a text between quotation marks.`, line);
            continue;
        }
        if (!text.trim()) {
            report('error', `${path} is empty. Remove the line to show it in English.`, line);
            continue;
        }

        const wanted = placeholders(original);
        const found = placeholders(text);
        // "One more" does not need the number.
        const missing = wanted.filter(item => !found.includes(item) && !(plural && !path.endsWith('_other') && item === '{{count}}'));
        const unknown = found.filter(item => !wanted.includes(item));
        if (missing.length) report('error', `${path} has to contain ${list(missing)}, exactly as in English.`, line);
        if (unknown.length) report('error', `${path} contains ${list(unknown)}, which is not in the English text.`, line);

        const before = addresses(original);
        const after = addresses(text);
        const lost = before.filter(item => !after.includes(item));
        const added = after.filter(item => !before.includes(item));
        if (lost.length) report('error', `${path} has to contain ${list(lost)}, exactly as in English.`, line);
        if (added.length) report('error', `${path} contains ${list(added)}, which is not in the English text.`, line);
    }

    if (!texts.has('language.name')) report('error', 'language.name is missing. Write the name of the language in the language itself, such as Deutsch.');
    else if (code !== 'en' && texts.get('language.name') === 'English') report('error', 'language.name is still English. Write the name of your language, such as Deutsch.', lineOf(source, 'language.name', 'English'));

    const absent = expected.filter(path => !texts.has(path) && path !== 'language.name');
    if (absent.length) {
        const more = absent.length > 10 ? ` and ${absent.length - 10} more` : '';
        report('warning', `Missing texts, which will be in English (${absent.length}): ${absent.slice(0, 10).join(', ')}${more}.`);
    }

    const same = code === 'en' ? 0 : expected.filter(path => texts.has(path) && texts.get(path) === english.get(path)).length;
    return { problems, name: texts.get('language.name'), total: expected.length, present: expected.length - absent.length, same };
}

// The files can come from anyone: nothing in them may start a new line, and with it a command for GitHub Actions.
const clean = text => String(text).replace(/[\r\n]+/g, ' ');
const property = text => clean(text).replace(/%/g, '%25').replace(/:/g, '%3A').replace(/,/g, '%2C');
const cell = text => clean(text ?? '').replace(/[\\`*_[\]<>|@!#]/g, '\\$&');

const english = readTexts('en.json').texts;
const summary = ['## Translations', '', '| File | Language | Translated | Same as English | Result |', '| --- | --- | --- | --- | --- |'];
const details = [];
let failed = false;

for (const file of readdirSync(folder).sort()) {
    const result = check(file, english);
    const errors = result.problems.filter(problem => problem.level === 'error').length;
    const path = relative(repository, join(folder, file)).replace(/\\/g, '/');
    if (errors) failed = true;

    const count = result.total ? `${result.present} of ${result.total}` : '';
    const verdict = errors ? `❌ ${errors} to fix` : result.problems.length ? '⚠️ Not complete' : '✅ Ready';
    console.log(clean(`${file}: ${verdict}${count && `, ${count} texts, ${result.same} same as English`}`));
    summary.push(`| ${cell(file)} | ${cell(result.name)} | ${count} | ${result.same ?? ''} | ${verdict} |`);

    for (const { level, message, line } of result.problems) {
        const where = line ? `line ${line}: ` : '';
        if (onGitHub) console.log(`::${level} file=${property(path)}${line ? `,line=${line}` : ''}::${clean(message).replace(/%/g, '%25')}`);
        else console.log(clean(`  ${level}: ${where}${message}`));
        details.push(`- ${level === 'error' ? '❌' : '⚠️'} **${cell(file)}** ${where}${cell(message)}`);
    }
}

if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [...summary, '', ...details.slice(0, 200), ''].join('\n'));
}
process.exitCode = failed ? 1 : 0;
