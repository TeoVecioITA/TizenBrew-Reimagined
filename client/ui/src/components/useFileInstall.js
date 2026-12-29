import { useContext, useState } from 'preact/hooks';
import { GlobalStateContext } from './ClientContext.jsx';
import { useInstaller } from './useInstaller.js';
import { Events } from './WebSocketClient.js';

const MAX_FILES = 50;

// The content as Base64, or null when the file is empty or cannot be read.
function readFile(file) {
    return new Promise(resolve => {
        const reader = new FileReader();
        reader.onerror = () => resolve(null);
        reader.onload = () => resolve(reader.result.split(',')[1] || null);
        reader.readAsDataURL(file);
    });
}

/** One file is installed at once. Several go to the queue, which shows what became of each one. */
export function useFileInstall() {
    const { state } = useContext(GlobalStateContext);
    const { busy, start } = useInstaller();
    const [reading, setReading] = useState(false);

    /** Resolves with what was wrong as { key, args }, or null. */
    async function installFiles(chosen) {
        const files = Array.from(chosen);
        if (!files.length || reading) return null;
        if (files.length > MAX_FILES) return { key: 'dashboard.file.tooMany', args: { max: MAX_FILES } };
        setReading(true);
        const ready = [];
        const skipped = [];
        for (const file of files) {
            const isApp = /\.(wgt|tpk)$/i.test(file.name);
            const data = isApp ? await readFile(file) : null;
            if (data) ready.push({ label: file.name, data });
            else skipped.push({ name: file.name, isApp });
        }
        setReading(false);
        if (ready.length > 1 || ready.length && state.client.isBusy()) state.client.queueUploads(ready);
        else if (ready.length) start('file', { type: Events.InstallFile, payload: ready[0] });
        if (!skipped.length) return null;
        return files.length > 1 ? { key: 'dashboard.file.skipped', args: { files: skipped.map(file => file.name).join(', ') } }
            : { key: skipped[0].isApp ? 'dashboard.file.unreadable' : 'dashboard.file.wrongType' };
    }

    return { installFiles, busy: busy || reading };
}
