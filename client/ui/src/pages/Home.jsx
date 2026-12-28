import { FolderOpenIcon } from '@heroicons/react/24/outline';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useContext, useEffect } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import Item, { GitHubMark } from '../components/Item.jsx';
import MarketplaceTeaser from '../components/market/MarketplaceTeaser.jsx';
import { Events } from '../components/WebSocketClient.js';
import { useInstaller } from '../components/useInstaller.js';
import TBLogo from '../assets/tizenbrew.svg';
import '../styles/dashboard.css';

export default function Home() {
    const loc = useLocation();
    // Check if Tizen API is available
    const isTizenApiAvailable = typeof tizen !== 'undefined' && tizen.application && tizen.application.getAppInfo;

    useEffect(() => {
        if (!isTizenApiAvailable) loc.route('/ui/dist/index.html/desktop', true);
    }, []);

    return isTizenApiAvailable ? <TvHome /> : null;
}

function TvHome() {
    const context = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const { busy, activeCard, operation, start } = useInstaller();
    const progress = t(operation || 'dashboard.starting');

    // Check if TizenBrew is already installed.
    let isTizenBrewInstalled = false;
    try {
        tizen.application.getAppInfo('xvvl3S1bvH.TizenBrewStandalone');
        isTizenBrewInstalled = true;
    } catch (e) { }

    useEffect(() => setFocus('dash-card-tizenbrew'), []);

    useEffect(() => {
        if (
            context.state.client !== null &&
            context.state.client.socket &&
            context.state.client.socket.readyState === WebSocket.OPEN
        ) {
            const appInfo = tizen.application.getAppInfo();
            if (appInfo.packageId === 'xvvl3S1bTU') {
                alert(t('installer.installingAgain'));
                context.state.client.send({
                    type: Events.InstallPackage,
                    payload: {
                        url: 'reisxd/TizenBrewInstaller'
                    }
                });
            }

            try {
                if (appInfo.packageId === 'xvvl3S1bTI') {
                    tizen.application.getAppInfo('xvvl3S1bTU.TizenBrewStandalone');
                    alert(t('installer.alreadyInstalled'));
                }
            } catch (e) { }
        }
    }, [context.state.client, context.state.client?.socket?.readyState]);

    function cardState(id) {
        return { id, disabled: busy, busy: activeCard === id, busyLabel: progress };
    }

    return (
        <main className="dash-page is-tv">
            <div className="dash-shell">
                <header className="dash-heading">
                    <h1>{t('dashboard.title')}</h1>
                    <p className={`dash-hint ${busy ? 'is-busy' : ''}`} role="status">
                        {busy ? t('dashboard.busyHint', { status: progress }) : t('dashboard.tvHint')}
                    </p>
                </header>
                <div className="dash-grid dash-grid-tv">
                    <Item
                        {...cardState('tizenbrew')}
                        tone="primary"
                        icon={<img className="dash-brand-icon" src={TBLogo} alt="" />}
                        title={t(isTizenBrewInstalled ? 'installer.updateTB' : 'installer.installTB')}
                        description={t(isTizenBrewInstalled ? 'dashboard.tizenbrew.updateDescription' : 'dashboard.tizenbrew.description')}
                        action={t(isTizenBrewInstalled ? 'dashboard.update' : 'dashboard.install')}
                        onClick={() => start('tizenbrew', { type: Events.InstallPackage, payload: { url: 'reisxd/TizenBrew' } })}
                    />
                    <Item
                        {...cardState('usb')}
                        icon={<FolderOpenIcon />}
                        title={t('installer.installFromUSB')}
                        description={t('dashboard.usb.description')}
                        action={t('dashboard.usb.action')}
                        onClick={() => loc.route('/ui/dist/index.html/install-from-usb')}
                    />
                    <Item
                        {...cardState('github')}
                        icon={<GitHubMark />}
                        title={t('installer.installFromGH')}
                        description={t('dashboard.github.description')}
                        action={t('dashboard.github.action')}
                        onClick={() => loc.route('/ui/dist/index.html/install-from-gh')}
                    />
                </div>
                <MarketplaceTeaser />
            </div>
        </main>
    );
}
