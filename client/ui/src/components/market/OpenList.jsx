import { ArrowDownTrayIcon, ArrowUpTrayIcon, RectangleStackIcon, ShieldExclamationIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import bundle from '../../../../services/tizenbrew-installer-service/utils/bundle.json';
import { GlobalStateContext } from '../ClientContext.jsx';
import { readTextFile } from '../files.js';
import { FocusButton } from '../Item.jsx';
import ToolDialog, { DialogButton } from '../tools/ToolDialog.jsx';
import { homePath, useInstaller } from '../useInstaller.js';
import { Events } from '../WebSocketClient.js';
import AppChoice from './AppChoice.jsx';
import { LIST_ENDING, MAX_LIST_SIZE, isOnTv, readList, resolveApps, sourceOf } from './appList.js';
import { isTooNew } from './catalog.js';
import { useMarket } from './useMarket.js';

// These come from this program itself. Any other repository has to be chosen by hand.
const knownRepos = bundle.apps.map(app => app.repo.toLowerCase()).concat('reisxd/tizenbrew', 'reisxd/tizenbrewinstaller');
const describeKnown = app => {
    const known = bundle.apps.filter(item => app.state === 'github' && item.repo.toLowerCase() === app.repo.toLowerCase())[0];
    return known ? { ...app, icon: known.icon, requiredVersion: known.requiredVersion } : app;
};

/** The button that opens a list of apps, with its dialog. */
export default function OpenListButton({ label, focusKey }) {
    const { dispatch } = useContext(GlobalStateContext);
    const input = useRef(null);
    const [list, setList] = useState(null);

    async function open(file) {
        if (!file) return;
        const text = await readTextFile(file, MAX_LIST_SIZE);
        const result = text === null ? { error: 'FILE_INVALID' } : readList(text);
        if (result.error) dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'error', key: `lists.errors.${result.error}` } });
        else setList(result);
    }

    return (
        <>
            <FocusButton className="market-button" focusKey={focusKey} onClick={() => input.current.click()}>
                <ArrowUpTrayIcon /><span>{label}</span>
            </FocusButton>
            <input
                ref={input}
                type="file"
                accept={LIST_ENDING}
                hidden
                onChange={event => {
                    open(event.currentTarget.files[0]);
                    // Without this, choosing the same file again does not fire a change event.
                    event.currentTarget.value = '';
                }}
            />
            {list && <OpenListDialog list={list} onClose={() => setList(null)} />}
        </>
    );
}

function OpenListDialog({ list, onClose }) {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const { busy } = useInstaller();
    const { catalog, status, tvVersion } = useMarket();
    // Null until the TV answered. While it installs something, it does not.
    const [installed, setInstalled] = useState(null);
    const [changed, setChanged] = useState({});
    const { connectedToTV } = state.sharedData;

    useEffect(() => {
        if (!connectedToTV || busy) return;
        let isOpen = true;
        state.client.ask(Events.MyApps, {}).then(result => { if (isOpen) setInstalled(result.apps || []); });
        return () => { isOpen = false; };
    }, [connectedToTV]);

    const isLoading = !catalog && status !== 'error';
    const apps = isLoading ? [] : resolveApps(list.apps, catalog || { apps: [] }).map(describeKnown).map(app => {
        const isKnown = app.state === 'market' || app.state === 'github' && knownRepos.indexOf(app.repo.toLowerCase()) !== -1;
        const tooNew = isTooNew(app, tvVersion);
        const isPresent = !!installed && isOnTv(app, installed);
        const canInstall = !tooNew && (app.state === 'market' || app.state === 'github');
        const isWanted = isKnown && !app.isRoot && !isPresent;
        return { ...app, tooNew, isPresent, canInstall, isChosen: canInstall && (changed[app.key] === undefined ? isWanted : changed[app.key]) };
    });
    const chosen = apps.filter(app => app.isChosen);
    const needsTrust = apps.some(app => app.state === 'github' && knownRepos.indexOf(app.repo.toLowerCase()) === -1);

    function describe(app) {
        if (app.state === 'missing') return t('lists.missing');
        if (app.state === 'file') return t('lists.fromFile');
        if (app.tooNew) return t('market.needsTizen', { required: app.requiredVersion, current: tvVersion });
        if (app.isPresent) return t('lists.present');
        if (app.isRoot) return t('market.flags.root');
        return app.state === 'github' ? `GitHub: ${app.repo}` : '';
    }

    function confirm() {
        if (connectedToTV) state.client.queueInstall(chosen.map(app => ({ file: sourceOf(app), label: app.name })));
        else loc.route(homePath);
        onClose();
    }

    return (
        <ToolDialog
            name="open-list"
            title={list.name || t('lists.title')}
            icon={<RectangleStackIcon aria-hidden="true" />}
            closeOnBackdrop={false}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-open-list-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="tool-open-list-ok" variant="primary" disabled={connectedToTV && !chosen.length} onClick={confirm}>
                        {connectedToTV && <ArrowDownTrayIcon aria-hidden="true" />}
                        <span>{connectedToTV ? t('lists.install', { apps: chosen.length }) : t('myApps.connect.action')}</span>
                    </DialogButton>
                </>
            )}
        >
            <p className="alert-text">{t(connectedToTV ? 'lists.openText' : 'lists.connectFirst')}</p>
            {needsTrust && <p className="alert-notice"><ShieldExclamationIcon aria-hidden="true" /><span>{t('lists.trust')}</span></p>}
            {isLoading && <p className="tool-help" role="status">{t('market.loading')}</p>}
            <ul className="app-choice">
                {apps.map(app => (
                    <AppChoice
                        key={app.key}
                        app={app}
                        text={describe(app)}
                        isWarning={!app.canInstall || app.isRoot}
                        checked={app.isChosen}
                        disabled={!app.canInstall}
                        onChange={() => setChanged(current => ({ ...current, [app.key]: !app.isChosen }))}
                    />
                ))}
            </ul>
        </ToolDialog>
    );
}
