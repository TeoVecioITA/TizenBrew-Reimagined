import { ArrowUturnLeftIcon, DocumentIcon, FolderIcon } from '@heroicons/react/24/outline';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useContext, useEffect } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import { FocusButton } from '../components/Item.jsx';
import { Events } from '../components/WebSocketClient.js';
import { homePath, isTv, keepNativeKeys, useInstaller } from '../components/useInstaller.js';
import '../styles/dashboard.css';

function isPackage(file) {
    return !file.isDirectory && /\.(wgt|tpk)$/i.test(file.name);
}

export default function InstallFromUSB() {
    const { state } = useContext(GlobalStateContext);
    const loc = useLocation();
    const { t } = useTranslation();
    const { busy, start } = useInstaller();
    const { directory } = state.sharedData;

    useEffect(() => {
        state.client?.send({
            type: Events.NavigateDirectory,
            payload: '/media'
        });
    }, [state.client]);

    useEffect(() => {
        if (isTv) setFocus(directory.length ? 'dash-file-0' : 'sn:focusable-item-1');
    }, [directory]);

    function open(file) {
        if (file.isDirectory) {
            state.client?.send({
                type: Events.NavigateDirectory,
                payload: file.path
            });
        } else if (start('usb', { type: Events.InstallPackage, payload: { url: file.path } })) {
            loc.route(homePath);
        }
    }

    return (
        <main className={`dash-page ${isTv ? 'is-tv' : ''}`} onKeyDown={keepNativeKeys}>
            <section className="dash-panel dash-panel-wide" aria-labelledby="usb-title">
                <span className="dash-card-icon"><FolderIcon /></span>
                <h1 id="usb-title">{t('installer.usbTitle')}</h1>
                <p className="dash-panel-text">{t('installer.usbHint')}</p>
                {!directory.some(isPackage) && <p className="dash-empty">{t('installer.usbEmpty')}</p>}
                <ul className="dash-files">
                    {directory.map((file, index) => {
                        // The service always sends the parent folder first.
                        const isParent = index === 0 && file.isDirectory;
                        const FileIcon = isParent ? ArrowUturnLeftIcon : file.isDirectory ? FolderIcon : DocumentIcon;
                        return (
                            <li key={`${index}-${file.path}`}>
                                <FocusButton
                                    className="dash-file"
                                    focusKey={`dash-file-${index}`}
                                    disabled={!file.isDirectory && (busy || !isPackage(file))}
                                    onClick={() => open(file)}
                                >
                                    <FileIcon className="dash-file-icon" />
                                    <span className="dash-file-name">{isParent ? t('dashboard.usb.parent') : file.name}</span>
                                </FocusButton>
                            </li>
                        );
                    })}
                </ul>
            </section>
        </main>
    );
}
