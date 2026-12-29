import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from './ClientContext.jsx';
import { LIST_ENDING } from './market/appList.js';
import { useListFile } from './market/OpenList.jsx';
import { useFileInstall } from './useFileInstall.js';
import { homePath } from './useInstaller.js';
import { connectFirstNotice } from './WebSocketClient.js';

const hasFiles = event => !!event.dataTransfer && Array.from(event.dataTransfer.types).indexOf('Files') !== -1;

/** Files can be dropped anywhere on the page: apps are installed, and a list of apps is opened. */
export default function DropZone() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const [dragging, setDragging] = useState(false);
    const { installFiles } = useFileInstall();
    const openListFile = useListFile();
    const latest = useRef(null);

    latest.current = async files => {
        const list = files.filter(file => file.name.toLowerCase().slice(-LIST_ENDING.length) === LIST_ENDING)[0];
        if (list) {
            openListFile(list);
            return;
        }
        if (!state.sharedData.connectedToTV) {
            dispatch({ type: 'ADD_NOTIFICATION', payload: { id: connectFirstNotice, type: 'warning', key: 'drop.connectFirst' } });
            loc.route(homePath);
            return;
        }
        const problem = await installFiles(files);
        if (problem) dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'error', ...problem } });
    };

    useEffect(() => {
        // Entering and leaving is reported for every element on the way.
        let timer = null;
        const over = event => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            setDragging(true);
            clearTimeout(timer);
            timer = setTimeout(() => setDragging(false), 250);
        };
        const drop = event => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            clearTimeout(timer);
            setDragging(false);
            latest.current(Array.from(event.dataTransfer.files));
        };
        window.addEventListener('dragover', over);
        window.addEventListener('drop', drop);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('dragover', over);
            window.removeEventListener('drop', drop);
        };
    }, []);

    if (!dragging) return null;
    return (
        <div className="drop-zone" aria-hidden="true">
            <div><ArrowDownTrayIcon /><p>{t('drop.title')}</p><p>{t('drop.text')}</p></div>
        </div>
    );
}
