import { ArrowDownTrayIcon, ArrowPathIcon, SparklesIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import Markdown from '../Markdown.jsx';
import { useInstaller } from '../useInstaller.js';
import ToolDialog, { DialogButton } from './ToolDialog.jsx';

const LATER_KEY = 'tizenbrew-update-later';
const runningPhases = ['downloading', 'waiting', 'restarting'];

function readLater() {
    try { return sessionStorage.getItem(LATER_KEY); } catch (_) { return null; }
}

export const isUpdating = appInfo => !!appInfo && !!appInfo.install && runningPhases.indexOf(appInfo.install.phase) !== -1;

/** What the update is doing, for the dialog and for the card on the Tools page. */
export function UpdateProgress({ install }) {
    const { t } = useTranslation();
    const { phase, progress } = install;

    return (
        <div role="status">
            <p className="tool-help">{t(`update.${phase}`, { progress: progress || 0 })}</p>
            <div className="alert-progress" aria-hidden="true">
                <div className="update-bar" style={{ width: `${phase === 'downloading' ? progress || 2 : 100}%` }} />
            </div>
        </div>
    );
}

export function ReleaseNotes({ notes, isOpen }) {
    const { t } = useTranslation();
    return <details className="update-notes" open={isOpen}><summary>{t('update.notes')}</summary><Markdown text={notes} /></details>;
}

/** Shows up as soon as a newer version was found. "Later" keeps it closed until the app is started again. */
export default function UpdateDialog({ isBlocked }) {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { busy } = useInstaller();
    const [later, setLater] = useState(readLater);
    const { appInfo, problem, qrCodeShow } = state.sharedData;
    const update = appInfo && appInfo.update;
    const phase = appInfo && appInfo.install ? appInfo.install.phase : 'idle';
    const isRunning = isUpdating(appInfo);

    if (!update || !appInfo.canInstall || later === update.version) return null;
    // An update that is running stays visible. Otherwise nothing else is interrupted.
    if (!isRunning && (isBlocked || busy || problem || qrCodeShow)) return null;

    function close() {
        try { sessionStorage.setItem(LATER_KEY, update.version); } catch (_) { }
        setLater(update.version);
    }

    return (
        <ToolDialog
            name="update"
            title={t('update.title', { version: update.version })}
            icon={<SparklesIcon aria-hidden="true" />}
            tone={phase === 'failed' ? 'warning' : 'info'}
            initialFocus="tool-update-ok"
            closeOnBackdrop={false}
            onClose={close}
            footer={(
                <>
                    <DialogButton focusKey="tool-update-cancel" onClick={close}>{t(isRunning ? 'alerts.actions.close' : 'update.later')}</DialogButton>
                    {phase === 'failed' && (
                        <a className="alert-btn alert-btn-secondary" href={update.url} target="_blank" rel="noopener noreferrer">{t('version.download')}</a>
                    )}
                    <DialogButton focusKey="tool-update-ok" variant="primary" disabled={isRunning} onClick={() => state.client.installUpdate()}>
                        {isRunning ? <ArrowPathIcon className="dash-spinner" aria-hidden="true" /> : <ArrowDownTrayIcon aria-hidden="true" />}
                        <span>{t(phase === 'failed' ? 'market.retry' : 'update.install')}</span>
                    </DialogButton>
                </>
            )}
        >
            <p className="alert-text">{t(phase === 'failed' ? 'update.failed' : 'update.text')}</p>
            {isRunning && <UpdateProgress install={appInfo.install} />}
            {!isRunning && update.notes && <ReleaseNotes notes={update.notes} isOpen />}
        </ToolDialog>
    );
}
