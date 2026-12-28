"use strict";

const UPLOAD_ID = /^upload:[\w-]{1,60}$/;
const MAX_TOTAL = 600 * 1024 * 1024;

/** The files chosen on this computer that wait in the install queue. They are only kept in memory. */
function createUploads(options) {
    const maxTotal = options && options.maxTotal || MAX_TOTAL;
    const files = new Map();

    const isUpload = id => typeof id === 'string' && UPLOAD_ID.test(id);

    /** Returns false when the file is not accepted. Its install then reports that the file is missing. */
    function add(id, file, owner) {
        if (!isUpload(id) || files.has(id) || !file.buffer.length) return false;
        let total = file.buffer.length;
        files.forEach(other => { total += other.buffer.length; });
        if (total > maxTotal) return false;
        files.set(id, { buffer: file.buffer, label: file.label, owner, isQueued: false });
        return true;
    }

    /** Forgets the files that the queue does not need any more. A failed one can still be repeated. */
    function follow(items) {
        items.forEach(item => { if (files.has(item.file)) files.get(item.file).isQueued = true; });
        files.forEach((file, id) => {
            if (file.isQueued && !items.some(item => item.file === id && item.state !== 'done')) files.delete(id);
        });
    }

    /** A page that was closed can no longer add its files to the queue. */
    function forgetOwner(owner) {
        files.forEach((file, id) => { if (!file.isQueued && file.owner === owner) files.delete(id); });
    }

    return { isUpload, add, follow, forgetOwner, get: id => files.get(id) || null, count: () => files.size };
}

module.exports = { createUploads };
