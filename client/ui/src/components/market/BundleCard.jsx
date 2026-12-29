import { ArrowDownTrayIcon, ArrowPathIcon, ArrowTopRightOnSquareIcon, ClockIcon, QueueListIcon } from '@heroicons/react/20/solid';
import { ComputerDesktopIcon, RectangleStackIcon } from '@heroicons/react/24/outline';
import { useContext, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import bundle from '../../../../services/tizenbrew-installer-service/utils/bundle.json';
import { isPhone } from '../alerts/problems.js';
import { GlobalStateContext } from '../ClientContext.jsx';
import { FocusButton } from '../Item.jsx';
import { bundleCard, homePath, isTv, useInstaller } from '../useInstaller.js';
import { Events, connectFirstNotice } from '../WebSocketClient.js';
import AppLogo from './AppLogo.jsx';
import GameHostDialog from './GameHostDialog.jsx';
import { isTooNew } from './catalog.js';
import { useMarketData } from './useMarket.js';
import '../../styles/market.css';

/** The apps in the service's bundle.json, one by one or all together. Their texts are in the language files. */
export default function BundleCard() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    // Known once the Marketplace was open. Before that the service refuses an app that is too new.
    const { tvVersion } = useMarketData();
    const [assisted, setAssisted] = useState(null);
    const { busy, activeCard, operation, start } = useInstaller();
    const { connectedToTV, queue } = state.sharedData;

    const apps = bundle.apps.map(app => ({
        ...app,
        isTooNew: isTooNew(app, tvVersion),
        isInstalling: activeCard === bundleCard(app.repo),
        isQueued: queue.items.some(item => item.state === 'waiting' && item.file === app.repo)
    }));
    const open = apps.filter(app => !app.isTooNew && !app.isInstalling && !app.isQueued);

    function install(chosen) {
        // The installer on the TV only connects while it installs.
        if (!isTv && !connectedToTV) {
            dispatch({ type: 'ADD_NOTIFICATION', payload: { id: connectFirstNotice, type: 'warning', key: 'market.connectFirst', args: { app: chosen.map(app => app.name).join(', ') } } });
            loc.route(homePath);
        } else if (!isTv && (busy || chosen.length > 1)) state.client.queueInstall(chosen.map(app => ({ file: app.repo, label: app.name })));
        else start(bundleCard(chosen[0].repo), { type: Events.InstallPackage, payload: { url: chosen[0].repo } });
    }

    return (
        <section className="market-bundle" aria-labelledby="market-bundle-title">
            <header className="market-bundle-head">
                <span className="dash-card-icon"><RectangleStackIcon /></span>
                <div className="market-bundle-copy">
                    <h2 id="market-bundle-title">{t('bundle.title')}</h2>
                    <p>{t('bundle.text')}</p>
                </div>
                {!isTv && (
                    <FocusButton className="market-button market-button-install" focusKey="market-bundle-all" disabled={!open.length} onClick={() => install(open)}>
                        <ArrowDownTrayIcon /><span>{t('bundle.installAll')}</span>
                    </FocusButton>
                )}
            </header>
            <ul className="market-bundle-apps">
                {apps.map(app => {
                    const joinsQueue = busy && !isTv && !app.isInstalling && !app.isQueued;
                    const Icon = app.isInstalling ? ArrowPathIcon : app.isQueued ? ClockIcon : joinsQueue ? QueueListIcon : ArrowDownTrayIcon;
                    return (
                        <li key={app.id} className={app.isInstalling ? 'is-installing' : ''}>
                            <AppLogo app={app} />
                            <div className="market-bundle-copy">
                                <h3>{app.name}</h3>
                                <p>{t(`bundle.apps.${app.id}`)}</p>
                                <p className={app.isTooNew ? 'market-card-hint is-blocked' : 'market-bundle-meta'}>
                                    {app.isInstalling ? t(operation || 'dashboard.starting')
                                        : app.isTooNew ? t('market.needsTizen', { required: app.requiredVersion, current: tvVersion })
                                            : t('market.minimumTizen', { version: app.requiredVersion })}
                                </p>
                            </div>
                            <div className="market-bundle-actions">
                                <FocusButton
                                    className={`market-button ${app.isInstalling ? 'is-busy' : ''}`}
                                    focusKey={`market-bundle-${app.id}`}
                                    disabled={app.isTooNew || app.isInstalling || app.isQueued || (busy && isTv)}
                                    aria-label={app.isInstalling || app.isQueued ? undefined : t(joinsQueue ? 'queue.addApp' : 'market.installApp', { app: app.name })}
                                    onClick={() => install([app])}
                                >
                                    <Icon className={app.isInstalling ? 'dash-spinner' : ''} />
                                    <span>{t(app.isInstalling ? 'market.installing' : app.isQueued ? 'queue.waiting' : joinsQueue ? 'queue.add' : 'market.install')}</span>
                                </FocusButton>
                                {!isTv && !isPhone && app.needsGameHost && (
                                    <FocusButton className="market-button" focusKey={`market-bundle-${app.id}-host`} onClick={() => setAssisted(app)}>
                                        <ComputerDesktopIcon /><span>{t('gameHost.action')}</span>
                                    </FocusButton>
                                )}
                                {!isTv && (
                                    <a className="market-button" href={`https://github.com/${app.repo}`} target="_blank" rel="noopener noreferrer" aria-label={t('market.detailsOf', { app: app.name })}>
                                        <span>{t('market.details')}</span><ArrowTopRightOnSquareIcon />
                                    </a>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {assisted && <GameHostDialog app={assisted} onClose={() => setAssisted(null)} />}
        </section>
    );
}
