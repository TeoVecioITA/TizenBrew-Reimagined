import { ArrowDownTrayIcon, ArrowPathIcon, ArrowUturnLeftIcon, DocumentArrowDownIcon, PencilSquareIcon, TrashIcon, TvIcon } from '@heroicons/react/20/solid';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import { FocusButton } from '../components/Item.jsx';
import { Events } from '../components/WebSocketClient.js';
import { saveFile } from '../components/files.js';
import OpenListButton from '../components/market/OpenList.jsx';
import { sourceOf, writeList } from '../components/market/appList.js';
import TvListDialog from '../components/market/TvListDialog.jsx';
import AppLogo from '../components/market/AppLogo.jsx';
import { formatDate, formatSize, safeUrl } from '../components/market/catalog.js';
import { marketPath } from '../components/market/useMarket.js';
import NoteDialog from '../components/tools/NoteDialog.jsx';
import VersionsDialog from '../components/tools/VersionsDialog.jsx';
import ToolDialog, { DialogButton } from '../components/tools/ToolDialog.jsx';
import { bundleCard, homePath, keepNativeKeys, marketCard, removeCard, useInstaller } from '../components/useInstaller.js';
import bundle from '../../../services/tizenbrew-installer-service/utils/bundle.json';
import '../styles/dashboard.css';
import '../styles/market.css';
import '../styles/tools.css';

const TIZENBREW_ID = 'xvvl3S1bvH';
const repoCards = { 'reisxd/tizenbrew': 'tizenbrew', 'reisxd/tizenbrewinstaller': 'installer' };
const cardOf = update => update.marketFile ? marketCard(update.marketFile)
    : repoCards[update.repo.toLowerCase()] || (bundle.apps.some(app => app.repo.toLowerCase() === update.repo.toLowerCase()) ? bundleCard(update.repo) : 'github');
const fileOf = update => update.marketFile || update.repo;

export default function MyApps() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const { client } = state;
    const { connectedToTV, connection, serviceConnected } = state.sharedData;
    const { busy, activeCard, operation, start } = useInstaller();
    const [list, setList] = useState(null);
    const [status, setStatus] = useState('idle');
    const [chosen, setChosen] = useState(null);
    // { kind: 'note', 'versions' or 'tvs', app }
    const [dialog, setDialog] = useState(null);
    const request = useRef(0);
    const isReady = !!client && serviceConnected && connectedToTV;
    // Every install or removal changes the list. While one is running, the TV does not answer.

    async function load() {
        const id = ++request.current;
        setStatus('loading');
        const result = await client.loadMyApps();
        if (id !== request.current) return;
        if (result.error) {
            setStatus(result.error.code === 'INSTALL_IN_PROGRESS' ? 'busy' : 'error');
            return;
        }
        setList(result);
        setStatus('ready');
    }

    useEffect(() => {
        if (!isReady) {
            request.current++;
            setList(null);
            setStatus('idle');
        }
    }, [isReady, connection.ip]);

    useEffect(() => {
        if (isReady && !busy) load();
    }, [isReady, connection.ip, busy]);

    const queued = state.sharedData.queue.items.filter(item => item.state === 'waiting').map(item => item.file);
    const updates = list ? list.apps.filter(app => app.update) : [];
    const openUpdates = updates.filter(app => queued.indexOf(fileOf(app.update)) === -1);
    const toFile = app => ({ file: fileOf(app.update), label: app.name });

    function update(app) {
        const { marketFile, repo } = app.update;
        if (busy) client.queueInstall([toFile(app)]);
        else start(cardOf(app.update), { type: Events.InstallPackage, payload: marketFile ? { marketFile } : { url: repo } });
    }

    // Apps that came from a file stay in the list by name, so that the user knows what is missing later.
    function save() {
        const tv = state.sharedData.savedTvs.filter(item => item.id === list.tvId)[0];
        const { file, apps } = writeList(t('lists.backupName', { tv: tv && (tv.label || tv.model || tv.name) || 'TV' }), list.apps);
        const missing = apps.filter(app => !sourceOf(app)).map(app => app.name).join(', ');
        saveFile(file);
        dispatch({ type: 'ADD_NOTIFICATION', payload: { type: missing ? 'warning' : 'success', key: missing ? 'lists.savedWithout' : 'lists.saved', args: { file: file.name, apps: apps.length, missing } } });
    }

    function remove(app) {
        setChosen(null);
        start(removeCard(app.packageId), { type: Events.RemoveApp, payload: { packageId: app.packageId, label: app.name } });
    }

    return (
        <main className="dash-page" onKeyDown={keepNativeKeys}>
            <div className="dash-shell">
                <header className="dash-heading">
                    <h1>{t('myApps.title')}</h1>
                    <p className="dash-hint">{t('myApps.intro')}</p>
                </header>

                {!isReady && (
                    <div className="market-message">
                        <h2>{t('myApps.connect.title')}</h2>
                        <p>{t('myApps.connect.text')}</p>
                        <FocusButton className="market-button market-button-install" focusKey="my-apps-connect" onClick={() => loc.route(homePath)}>{t('myApps.connect.action')}</FocusButton>
                    </div>
                )}

                {isReady && (
                    <div className="my-apps-bar">
                        <p role="status">
                            {list ? t(updates.length ? 'myApps.countUpdates' : 'myApps.count', { count: list.apps.length, updates: updates.length })
                                : t(status === 'error' ? 'myApps.error' : busy ? 'myApps.busy' : 'myApps.loading')}
                        </p>
                        <div className="tool-actions">
                            {openUpdates.length > 1 && (
                                <FocusButton className="market-button market-button-install" focusKey="my-apps-update-all" onClick={() => client.queueInstall(openUpdates.map(toFile))}>
                                    <ArrowDownTrayIcon /><span>{t('myApps.updateAll', { count: openUpdates.length })}</span>
                                </FocusButton>
                            )}
                            <FocusButton className="market-button" focusKey="my-apps-refresh" disabled={busy || status === 'loading'} onClick={load}>
                                <ArrowPathIcon className={status === 'loading' ? 'dash-spinner' : ''} /><span>{t('myApps.refresh')}</span>
                            </FocusButton>
                        </div>
                    </div>
                )}

                {isReady && (
                    <div className="my-apps-backup">
                        <p>{t('lists.backupText')}</p>
                        <div className="tool-actions">
                            <FocusButton className="market-button" focusKey="my-apps-save" disabled={!list || !list.apps.length} onClick={save}>
                                <DocumentArrowDownIcon /><span>{t('lists.backup')}</span>
                            </FocusButton>
                            <OpenListButton label={t('lists.restore')} focusKey="my-apps-restore" />
                            <FocusButton className="market-button" focusKey="my-apps-tvs" onClick={() => setDialog({ kind: 'tvs' })}>
                                <TvIcon /><span>{t('lists.fromTv.action')}</span>
                            </FocusButton>
                        </div>
                    </div>
                )}

                {isReady && list && !list.isFromTv && <p className="tool-note">{t('myApps.onlyOwn')}</p>}
                {isReady && list && !list.updatesKnown && <p className="tool-help">{t('myApps.updatesUnknown')}</p>}
                {isReady && list && !list.apps.length && (
                    <div className="market-message">
                        <h2>{t('myApps.empty.title')}</h2>
                        <p>{t('myApps.empty.text')}</p>
                        <FocusButton className="market-button" focusKey="my-apps-market" onClick={() => loc.route(marketPath)}>{t('market.teaser.action')}</FocusButton>
                    </div>
                )}

                {isReady && list && (
                    <ul className="my-apps">
                        {list.apps.map(app => (
                            <AppRow
                                key={app.packageId}
                                app={app}
                                busy={busy}
                                isUpdating={!!app.update && activeCard === cardOf(app.update)}
                                isRemoving={activeCard === removeCard(app.packageId)}
                                isQueued={!!app.update && queued.indexOf(fileOf(app.update)) !== -1}
                                operation={operation}
                                onUpdate={() => update(app)}
                                note={state.sharedData.library.notes[app.packageId]}
                                onRemove={() => setChosen(app)}
                                onNote={() => setDialog({ kind: 'note', app })}
                                onVersions={() => setDialog({ kind: 'versions', app })}
                            />
                        ))}
                    </ul>
                )}
            </div>

            {dialog && dialog.kind === 'note' && <NoteDialog app={dialog.app} onClose={() => setDialog(null)} />}
            {dialog && dialog.kind === 'versions' && <VersionsDialog app={dialog.app} onClose={() => setDialog(null)} />}
            {dialog && dialog.kind === 'tvs' && <TvListDialog onClose={() => setDialog(null)} />}

            {chosen && (
                <ToolDialog
                    name="remove"
                    title={t('myApps.remove.title', { app: chosen.name })}
                    icon={<TrashIcon aria-hidden="true" />}
                    tone="error"
                    onClose={() => setChosen(null)}
                    footer={(
                        <>
                            <DialogButton focusKey="tool-remove-cancel" onClick={() => setChosen(null)}>{t('dashboard.cancel')}</DialogButton>
                            <DialogButton focusKey="tool-remove-ok" variant="danger" disabled={busy} onClick={() => remove(chosen)}>
                                <TrashIcon aria-hidden="true" /><span>{t('myApps.remove.confirm')}</span>
                            </DialogButton>
                        </>
                    )}
                >
                    <p className="alert-text">{t(chosen.packageId === TIZENBREW_ID ? 'alerts.dataLossTizenBrew' : 'alerts.dataLoss', { app: chosen.name })}</p>
                </ToolDialog>
            )}
        </main>
    );
}

function AppRow({ app, busy, isUpdating, isRemoving, isQueued, operation, note, onUpdate, onRemove, onNote, onVersions }) {
    const { t, i18n } = useTranslation();
    const { update } = app;
    const facts = [
        app.version && t('market.version', { version: app.version }),
        app.size > 0 && formatSize(app.size, i18n.language),
        app.installedAt && t('myApps.installedOn', { date: formatDate(app.installedAt, i18n.language) })
    ].filter(Boolean).join(' · ');

    return (
        <li className={isUpdating || isRemoving ? 'is-busy' : ''}>
            <AppLogo app={{ name: app.name, icon: safeUrl(app.icon) }} />
            <div className="my-apps-copy">
                <h2 dir="auto">{app.name}</h2>
                <p>{isUpdating || isRemoving ? t(isRemoving ? 'myApps.removing' : operation || 'dashboard.starting') : facts}</p>
                {update && !isUpdating && <p className="my-apps-update">{t('myApps.newVersion', { version: update.version })}</p>}
                {note && <p className="note-text" dir="auto">{note}</p>}
            </div>
            <div className="tool-actions">
                {update && (
                    <FocusButton
                        className={`market-button market-button-install ${isUpdating ? 'is-busy' : ''}`}
                        focusKey={`update-${app.packageId}`}
                        disabled={isUpdating || isQueued}
                        aria-label={t('myApps.updateApp', { app: app.name })}
                        onClick={onUpdate}
                    >
                        {isUpdating ? <ArrowPathIcon className="dash-spinner" /> : <ArrowDownTrayIcon />}
                        <span>{t(isQueued ? 'queue.waiting' : 'dashboard.update')}</span>
                    </FocusButton>
                )}
                <FocusButton className="market-button" focusKey={`note-${app.packageId}`} aria-label={t('notes.title', { app: app.name })} onClick={onNote}><PencilSquareIcon /><span>{t(note ? 'notes.change' : 'notes.add')}</span></FocusButton>
                <FocusButton className="market-button" focusKey={`versions-${app.packageId}`} disabled={busy} aria-label={t('versions.title', { app: app.name })} onClick={onVersions}><ArrowUturnLeftIcon /><span>{t('versions.action')}</span></FocusButton>
                {app.isRemovable && (
                    <FocusButton className="market-button" focusKey={`remove-${app.packageId}`} disabled={busy} aria-label={t('myApps.removeApp', { app: app.name })} onClick={onRemove}>
                        {isRemoving ? <ArrowPathIcon className="dash-spinner" /> : <TrashIcon />}<span>{t('myApps.remove.action')}</span>
                    </FocusButton>
                )}
            </div>
        </li>
    );
}
