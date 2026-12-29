"use strict";

/**
 * Reads the files in "sources", then renews "catalog.json" and the copies in "backup". GitHub runs it every day.
 * By hand: npm install in client/services/tizenbrew-installer-service, then node marketplace/build.js
 * A source that fails keeps what it had, the others are renewed, and the script ends with an error.
 */

const { createHash } = require('crypto');
const { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } = require('fs');
const { basename, extname, join } = require('path');

const service = join(__dirname, '..', 'client', 'services', 'tizenbrew-installer-service', 'utils');
const { openSnapshot, readSources } = require(join(service, 'Marketplace.js'));
const { MARKETPLACE_PUBLIC_KEY } = require(join(service, 'marketplaceKey.js'));

const MAX_LIST_SIZE = 16 * 1024 * 1024;
const MAX_PACKAGE_SIZE = 512 * 1024 * 1024;
const HOUR = 60 * 60 * 1000;
const isText = value => typeof value === 'string' && value.trim() !== '';

function check(condition, problem) {
    if (!condition) throw new Error(problem);
}

async function download(url, maxSize) {
    const headers = { 'User-Agent': 'TizenBrew-Reimagined' };
    const isApi = url.startsWith('https://api.github.com/');
    if (isApi && process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(120000) });
    check(response.ok, `${url} answered with HTTP ${response.status}`);
    check(Number(response.headers.get('content-length') || 0) <= maxSize, `${url} is too large`);
    const body = Buffer.from(await response.arrayBuffer());
    check(body.length <= maxSize, `${url} is too large`);
    return body;
}

// The signed list is kept byte for byte, so the program can check the signature itself.
async function readSignedCatalog(source, folder) {
    check(isText(source.url), '"url" is missing');
    const raw = await download(source.url, MAX_LIST_SIZE);
    const snapshot = openSnapshot(raw, MARKETPLACE_PUBLIC_KEY);
    check(snapshot.time - Date.now() < HOUR, 'the list is dated in the future');
    const file = join(folder, 'backup', `${source.id}.json.signed`);
    if (existsSync(file)) {
        const kept = openSnapshot(readFileSync(file), MARKETPLACE_PUBLIC_KEY);
        check(snapshot.time >= kept.time, 'the list is older than the copy');
        // A list that is suddenly almost empty is a fault at the source. The copy is there for that.
        check(snapshot.entries.size * 2 >= kept.entries.size, `the list has ${snapshot.entries.size} files, the copy has ${kept.entries.size}. If that is right, delete the copy and run this again`);
    }
    return { apps: [], count: snapshot.entries.size, backup: { file, raw } };
}

// "app-v*.wgt" stands for the one file of the release with that name and any version.
function findAsset(release, pattern) {
    const expression = new RegExp(`^${pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    const found = release.assets.filter(asset => expression.test(asset.name));
    check(found.length === 1, `${found.length || 'no'} files of ${release.tag_name} match "${pattern}". The release has: ${release.assets.map(asset => asset.name).join(', ')}`);
    return found[0];
}

// The name in the list has to stay the same with every version, the program recognizes the app by it.
function nameFile(id, pattern) {
    const name = pattern.replace(/[-_.]?v?\*/g, '');
    return name.toLowerCase().startsWith(id) ? name : `${id}-${name}`;
}

async function readGitHubApp(source) {
    // Only here, so that a check of the signed list needs no other packages.
    const { parsePackage } = require(join(service, 'PackageInstallation.js'));
    check(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(source.repo), '"repo" has to look like owner/name');
    ['name', 'description', 'category'].forEach(key => check(isText(source[key]), `"${key}" is missing`));
    check(Array.isArray(source.files) && source.files.length, '"files" is missing');
    source.files.forEach(file => check(isText(file.asset) && /\.(?:wgt|tpk)$/.test(file.asset), 'every file needs an "asset" that ends in .wgt or .tpk'));
    check(source.files.length === 1 || source.files.every(file => isText(file.variant)), 'with several files each one needs a "variant"');

    const release = JSON.parse(await download(`https://api.github.com/repos/${source.repo}/releases/latest`, MAX_LIST_SIZE));
    const apps = await Promise.all(source.files.map(async file => {
        const asset = findAsset(release, file.asset);
        const buffer = await download(asset.browser_download_url, MAX_PACKAGE_SIZE);
        const sha256 = createHash('sha256').update(buffer).digest('hex');
        check(!asset.digest || asset.digest === `sha256:${sha256}`, `${asset.name} is not the file GitHub describes`);
        const pkg = await parsePackage(buffer);
        return {
            file: nameFile(source.id, file.asset),
            name: source.name,
            description: source.description,
            category: source.category,
            group: source.files.length > 1 ? source.name : null,
            variant: file.variant || source.name,
            repo: source.repo,
            host: 'github',
            version: pkg.version || undefined,
            package_id: pkg.packageId,
            required_version: pkg.requiredVersion || undefined,
            added: source.added,
            updated: String(release.published_at).slice(0, 10),
            icon: source.icon,
            preview_image: source.preview_image,
            flags: source.flags,
            download_url: asset.browser_download_url,
            size: buffer.length,
            sha256
        };
    }));
    return { apps, count: apps.length };
}

async function readList(source) {
    check(isText(source.url) && source.url.startsWith('https://'), '"url" has to start with https://');
    const list = JSON.parse(await download(source.url, MAX_LIST_SIZE));
    const usable = readSources(list).entries;
    check(usable.size, 'the list has no usable apps. Every app needs file, name, repo, host, download_url, size and sha256');
    const apps = list.apps.filter(app => app && usable.has(app.file));
    return { apps, count: apps.length };
}

const types = { apps2samsung: readSignedCatalog, github: readGitHubApp, json: readList };

async function build(folder) {
    const catalogFile = join(folder, 'catalog.json');
    const before = existsSync(catalogFile) ? JSON.parse(readFileSync(catalogFile, 'utf8')).apps : [];
    const files = readdirSync(join(folder, 'sources')).filter(file => extname(file) === '.json').sort();
    let failures = 0;

    const results = await Promise.all(files.map(async file => {
        const id = basename(file, '.json');
        try {
            check(/^[a-z0-9][a-z0-9-]{0,39}$/.test(id), 'the name of the file may only have small letters, numbers and hyphens');
            const source = Object.assign({}, JSON.parse(readFileSync(join(folder, 'sources', file), 'utf8')), { id });
            check(Object.prototype.hasOwnProperty.call(types, source.type), `"type" has to be one of ${Object.keys(types).join(', ')}`);
            const result = await types[source.type](source, folder);
            console.log(`${id}: ${result.count} files`);
            return Object.assign({ id }, result);
        } catch (error) {
            failures++;
            console.log(`::error file=marketplace/sources/${file}::${id}: ${error.message}`);
            return { id, apps: before.filter(app => app.source === id) };
        }
    }));

    const names = new Set();
    const apps = [];
    results.forEach(({ id, apps: found }) => found.forEach(app => {
        if (names.has(app.file)) {
            failures++;
            console.log(`::error file=marketplace/sources/${id}.json::${id}: another source already has a file named ${app.file}`);
            return;
        }
        names.add(app.file);
        apps.push(Object.assign({ source: id }, app, { source: id }));
    }));
    const catalog = { schemaVersion: 1, apps };
    // The program leaves out what it can't trust, so this has to be noticed here.
    const { entries } = readSources(catalog);
    apps.filter(app => app.adult !== true && !entries.has(app.file)).forEach(app => {
        failures++;
        console.log(`::error file=marketplace/sources/${app.source}.json::${app.source}: the program would leave out ${app.file}, because its data is not valid`);
    });

    writeFileSync(catalogFile, `${JSON.stringify(catalog, null, 4)}\n`);
    mkdirSync(join(folder, 'backup'), { recursive: true });
    results.filter(result => result.backup).forEach(({ backup }) => writeFileSync(backup.file, backup.raw));
    return failures;
}

module.exports = { build, findAsset, nameFile };

if (require.main === module) {
    build(__dirname).then(failures => { process.exitCode = failures ? 1 : 0; }, error => {
        console.error(error);
        process.exitCode = 1;
    });
}
