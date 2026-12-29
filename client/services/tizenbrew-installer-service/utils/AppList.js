"use strict";

const { mkdirSync, renameSync, writeFileSync } = require('fs');
const { join } = require('path');

/** The same format that the page writes and opens, see client/ui/src/components/market/appList.js. */
function buildAppList(name, records) {
    const apps = Object.keys(records).map(packageId => {
        const record = records[packageId];
        const app = { name: record.name || packageId, packageId };
        if (record.marketFile) app.marketFile = record.marketFile;
        else if (record.repo) app.repo = record.repo;
        return app;
    }).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
    return { type: 'tizenbrew-apps', version: 1, name, createdAt: new Date().toISOString(), apps };
}

/** Writes the list of a TV after every install and removal, so that nobody has to think of it before a reset. */
function saveAppList(directory, tv, records) {
    const list = buildAppList(tv.label || tv.model || tv.name || 'TV', records);
    const id = String(tv.id).replace(/[^A-Za-z0-9]+/g, '-').slice(-24);
    const title = list.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'TV';
    const file = join(directory, `${title}_${id}.tbapps`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(`${file}.tmp`, `${JSON.stringify(list, null, 2)}\n`);
    renameSync(`${file}.tmp`, file);
    return file;
}

module.exports = { buildAppList, saveAppList };
