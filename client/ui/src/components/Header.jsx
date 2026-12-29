import { ArrowPathIcon, BookOpenIcon, BuildingStorefrontIcon, HomeIcon, InformationCircleIcon, Squares2X2Icon, WrenchScrewdriverIcon } from '@heroicons/react/20/solid';
import { useEffect, useContext } from 'preact/hooks';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from './ClientContext.jsx';
import { FocusButton } from './Item.jsx';
import LanguageMenu from './LanguageMenu.jsx';
import { ProjectButtons } from './ProjectLinks.jsx';
import NotificationCenter from './alerts/NotificationCenter.jsx';
import { homePath, isRunning, isTv, keepNativeKeys } from './useInstaller.js';
import TBLogo from '../assets/tizenbrew.svg';
import '../styles/dashboard.css';
import '../styles/tools.css';

function NavButton({ path, label, showLabel, hint, children }) {
    const location = useLocation();
    const current = location.path === path.replace(/\/$/, '');

    return (
        <FocusButton
            className={`dash-icon-button ${current ? 'is-current' : ''}`}
            aria-label={hint ? `${label}. ${hint}` : label}
            aria-current={current ? 'page' : undefined}
            data-tip={hint || label}
            onClick={() => location.route(path)}
        >
            {children}
            {hint && <span className="dash-icon-mark" />}
            {showLabel && <span className="dash-icon-label">{label}</span>}
        </FocusButton>
    );
}

export default function Header() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { appInfo, certificate, connection, myApps, serviceConnected, state: operation } = state.sharedData;
    const updates = myApps ? myApps.apps.filter(app => app.update).length : 0;
    const running = isRunning(operation);
    const outcome = operation === 'installStatus.installed' || operation === 'installStatus.removed' ? 'is-success' : operation === 'installStatus.failed' ? 'is-error' : '';
    const operationLabel = running || outcome ? operation : serviceConnected ? 'service.waiting' : 'installer.serviceOffline';

    const toolsHint = appInfo?.update ? t('tools.hints.update', { version: appInfo.update.version })
        : certificate?.isPresent && !certificate.backedUpAt ? t('tools.hints.backup') : undefined;

    // The installer on the TV only connects while it installs, so "Disconnected" is its normal state there.
    const showConnection = !isTv || connection.status !== 'DISCONNECTED';

    useEffect(() => {
        if (isTv) setFocus('sn:focusable-item-1');
    }, []);

    return (
        <header data-app-header className={`dash-header ${isTv ? 'is-tv' : ''}`} onKeyDown={keepNativeKeys}>
            <nav aria-label={t('app.globalNavigation')} className="dash-header-inner">
                <a href={homePath} className="dash-header-logo" aria-label={t('header.home')} tabIndex={isTv ? -1 : undefined}>
                    <img src={TBLogo} alt="TizenBrew" />
                </a>
                <div className="dash-header-status">
                    {showConnection && (
                        <div className={`dash-pill dash-pill-${connection.status.toLowerCase()}`} role="status">
                            <span className="dash-pill-dot" />
                            <span className="dash-pill-text">{t(`connection.${connection.status}`, connection.status)}</span>
                            {connection.ip && <span className="dash-pill-detail">{connection.ip}</span>}
                            {connection.status === 'RECONNECTING' && connection.attempt > 0 && <span className="dash-pill-attempt">{t('connection.attempt', { count: connection.attempt })}</span>}
                        </div>
                    )}
                    <div className={`dash-pill dash-pill-operation ${running ? 'is-running' : outcome}`}>
                        {running ? <ArrowPathIcon className="dash-spinner" /> : <span className="dash-pill-dot" />}
                        <span className="dash-pill-text">{t(operationLabel)}</span>
                    </div>
                </div>
                <div className="dash-header-actions">
                    {/* Keep this first: other files focus it as sn:focusable-item-1, the key the library gives to the first button without one. */}
                    <NavButton path={homePath} label={t('header.home')}><HomeIcon className="dash-icon" /></NavButton>
                    <NavButton path="/ui/dist/index.html/marketplace" label={t('market.title')} showLabel><BuildingStorefrontIcon className="dash-icon" /></NavButton>
                    {!isTv && <NavButton path="/ui/dist/index.html/my-apps" label={t('myApps.title')} hint={updates ? t('reminders.updates.title', { count: updates }) : undefined} showLabel><Squares2X2Icon className="dash-icon" /></NavButton>}
                    <NavButton path="/ui/dist/index.html/guide" label={t('header.guide')} showLabel><BookOpenIcon className="dash-icon" /></NavButton>
                    {isTv
                        ? <NavButton path="/ui/dist/index.html/about" label={t('header.about')}><InformationCircleIcon className="dash-icon" /></NavButton>
                        : <NavButton path="/ui/dist/index.html/tools" label={t('tools.title')} hint={toolsHint}><WrenchScrewdriverIcon className="dash-icon" /></NavButton>}
                    {!isTv && <ProjectButtons />}
                    <LanguageMenu />
                    <NotificationCenter />
                </div>
            </nav>
        </header>
    );
}
