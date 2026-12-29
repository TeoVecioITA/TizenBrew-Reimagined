import { TvIcon, ArrowRightIcon, ArrowPathIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { BookOpenIcon, ClipboardDocumentCheckIcon, DocumentArrowUpIcon, DocumentTextIcon, LightBulbIcon, TvIcon as TvOutlineIcon } from '@heroicons/react/24/outline';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import ProjectLinks from '../components/ProjectLinks.jsx';
import Item, { FocusButton, GitHubMark } from '../components/Item.jsx';
import PcAddress from '../components/discovery/PcAddress.jsx';
import SavedTvs from '../components/discovery/SavedTvs.jsx';
import TvFinder from '../components/discovery/TvFinder.jsx';
import { readLastIp, useDiscovery } from '../components/discovery/useDiscovery.js';
import { LINKS } from '../components/guide/steps.js';
import FinalCheck from '../components/tools/FinalCheck.jsx';
import BundleCard from '../components/market/BundleCard.jsx';
import MarketplaceTeaser from '../components/market/MarketplaceTeaser.jsx';
import { Events } from '../components/WebSocketClient.js';
import { keepNativeKeys, useInstaller } from '../components/useInstaller.js';
import TBLogo from '../assets/tizenbrew.svg';
import '../styles/dashboard.css';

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

function isIpv4(address) {
    const parts = address.split('.');
    return parts.length === 4 && parts.every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

export default function Desktop() {
    const { state } = useContext(GlobalStateContext);

    return (
        <main className="dash-page" onKeyDown={keepNativeKeys}>
            {state.sharedData.finalCheck.active && <div className="tool-page-top"><FinalCheck /></div>}
            {state.sharedData.connectedToTV ? <Dashboard /> : <ConnectCard />}
        </main>
    );
}

function Dashboard() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const { busy, activeCard, operation, start } = useInstaller();
    const fileInput = useRef(null);
    const [dragging, setDragging] = useState(false);
    const [fileError, setFileError] = useState(null);
    const [reading, setReading] = useState(false);
    const ip = state.sharedData.connection?.ip;
    const progress = t(operation || 'dashboard.starting');

    // A file dropped next to the card would otherwise replace the page with that file.
    useEffect(() => {
        const ignoreDrop = (event) => event.preventDefault();
        window.addEventListener('dragover', ignoreDrop);
        window.addEventListener('drop', ignoreDrop);
        return () => {
            window.removeEventListener('dragover', ignoreDrop);
            window.removeEventListener('drop', ignoreDrop);
        };
    }, []);

    function installRepository(card, url) {
        start(card, { type: Events.InstallPackage, payload: { url } });
    }

    // One file is installed at once. Several go to the queue, which shows what became of each one.
    async function installFiles(chosen) {
        const files = Array.from(chosen);
        if (!files.length || busy || reading) return;
        if (files.length > MAX_FILES) {
            setFileError(t('dashboard.file.tooMany', { max: MAX_FILES }));
            return;
        }
        setFileError(null);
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
        if (skipped.length) {
            setFileError(files.length > 1 ? t('dashboard.file.skipped', { files: skipped.map(file => file.name).join(', ') })
                : t(skipped[0].isApp ? 'dashboard.file.unreadable' : 'dashboard.file.wrongType'));
        }
        if (ready.length > 1) state.client.queueUploads(ready);
        else if (ready.length) start('file', { type: Events.InstallFile, payload: ready[0] });
    }

    function cardState(id) {
        return { id, disabled: busy, busy: activeCard === id, busyLabel: progress };
    }

    return (
        <div className="dash-shell">
            <header className="dash-heading">
                <p className="dash-eyebrow"><span className="dash-eyebrow-dot" />{ip ? t('dashboard.connectedTo', { ip }) : t('connection.CONNECTED')}</p>
                <h1>{t('dashboard.title')}</h1>
                <p className={`dash-hint ${busy ? 'is-busy' : ''}`} role="status">
                    {busy ? t('dashboard.busyHint', { status: progress }) : t('dashboard.orderHint')}
                </p>
            </header>

            <div className="dash-grid">
                <Item
                    {...cardState('installer')}
                    className="dash-span-5"
                    icon={<TvOutlineIcon />}
                    badge={t('dashboard.step', { number: 1 })}
                    title={t('installer.installTBI')}
                    description={t('dashboard.installer.description')}
                    action={t('dashboard.install')}
                    onClick={() => installRepository('installer', 'reisxd/TizenBrewInstaller')}
                />
                <Item
                    {...cardState('tizenbrew')}
                    tone="primary"
                    className="dash-span-7"
                    icon={<img className="dash-brand-icon" src={TBLogo} alt="" />}
                    badge={t('dashboard.step', { number: 2 })}
                    title={t('installer.installTB')}
                    description={t('dashboard.tizenbrew.description')}
                    action={t('dashboard.install')}
                    onClick={() => installRepository('tizenbrew', 'reisxd/TizenBrew')}
                />
                <h2 className="dash-section">{t('dashboard.otherApps')}</h2>
                <Item
                    {...cardState('github')}
                    className="dash-span-6"
                    icon={<GitHubMark />}
                    title={t('installer.installFromGH')}
                    description={t('dashboard.github.description')}
                    action={t('dashboard.github.action')}
                    onClick={() => loc.route('/ui/dist/index.html/install-from-gh')}
                />
                <Item
                    {...cardState('file')}
                    className="dash-span-6"
                    icon={<DocumentArrowUpIcon />}
                    title={t('installer.selectToInstall')}
                    description={dragging ? t('dashboard.file.drop') : t('dashboard.file.description')}
                    error={!dragging && fileError}
                    action={t('dashboard.file.action')}
                    dragging={dragging}
                    onClick={() => fileInput.current.click()}
                    onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
                        if (!busy) setDragging(true);
                    }}
                    onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        installFiles(event.dataTransfer.files);
                    }}
                />
                <p className="dash-tip"><LightBulbIcon aria-hidden="true" /><span>{t('dashboard.githubTip')}</span></p>
            </div>
            <MarketplaceTeaser />
            <BundleCard />
            <input
                ref={fileInput}
                type="file"
                accept=".wgt,.tpk"
                multiple
                hidden
                onChange={(event) => {
                    const input = event.currentTarget;
                    installFiles(input.files);
                    // Without this, choosing the same file again does not fire a change event.
                    input.value = '';
                }}
            />

            {!state.sharedData.finalCheck.active && (
                <FocusButton
                    className="dash-help"
                    focusKey="dash-final-check"
                    onClick={() => {
                        state.client.send({ type: Events.FinalCheck, payload: { active: true } });
                        document.querySelector('.dash-page').scrollTop = 0;
                    }}
                >
                    <span className="dash-help-icon"><ClipboardDocumentCheckIcon /></span>
                    <span className="dash-help-copy">
                        <span className="dash-help-title">{t('finalCheck.teaser.title')}</span>
                        <span className="dash-help-text">{t('finalCheck.teaser.text')}</span>
                    </span>
                    <span className="dash-help-action">{t('finalCheck.teaser.action')}<ArrowRightIcon className="dash-card-arrow" /></span>
                </FocusButton>
            )}

            <FocusButton className="dash-help" focusKey="dash-help" onClick={() => loc.route('/ui/dist/index.html/guide')}>
                <span className="dash-help-icon"><BookOpenIcon /></span>
                <span className="dash-help-copy">
                    <span className="dash-help-title">{t('dashboard.guide.title')}</span>
                    <span className="dash-help-text">{t('dashboard.guide.description')}</span>
                </span>
                <span className="dash-help-action">{t('dashboard.guide.action')}<ArrowRightIcon className="dash-card-arrow" /></span>
            </FocusButton>

            <a className="dash-help" href={LINKS.notion} target="_blank" rel="noopener noreferrer">
                <span className="dash-help-icon"><DocumentTextIcon /></span>
                <span className="dash-help-copy">
                    <span className="dash-help-title">{t('dashboard.notion.title')}</span>
                    <span className="dash-help-text">{t('dashboard.notion.description')}</span>
                </span>
                <span className="dash-help-action">{t('dashboard.notion.action')}<ArrowTopRightOnSquareIcon className="dash-card-arrow" /></span>
            </a>

            <ProjectLinks />
        </div>
    );
}

function ConnectCard() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const [ip, setIp] = useState(() => state.sharedData.connection?.ip || readLastIp());
    const [invalid, setInvalid] = useState(false);
    const { tvs, connect } = useDiscovery();
    const foundIp = tvs.length && tvs[0].state === 'ready' ? tvs[0].ip : null;
    const { serviceConnected, savedTvs } = state.sharedData;
    const connection = state.sharedData.connection || { status: 'DISCONNECTED' };
    const isConnecting = connection.status === 'CONNECTING' || connection.status === 'RECONNECTING';
    const canConnect = !!ip.trim() && serviceConnected && !isConnecting;

    // Only fills an empty field: an address the user entered stays.
    useEffect(() => {
        if (foundIp) setIp(current => current.trim() ? current : foundIp);
    }, [foundIp]);

    function connectToKnown(address) {
        setIp(address);
        setInvalid(false);
        connect(address);
    }

    function connectToTv() {
        if (!canConnect) return;
        // Some phone keypads offer a comma instead of a dot.
        const address = ip.trim().replace(/,/g, '.');
        setIp(address);
        if (!isIpv4(address)) {
            setInvalid(true);
            return;
        }
        connect(address);
    }

    return (
        <section className="connection-layout" aria-labelledby="connection-title">
            <div className="find-layout">
            <div className="connection-card">
                <div className="connection-card-topline">
                    <span className="connection-step-mark"><TvIcon className="h-4 w-4" /></span>
                    <span>{t('installer.deviceSetup')}</span>
                    <span className={`connection-ready ${serviceConnected ? 'is-ready' : 'is-offline'}`}>
                        <span />
                        {serviceConnected ? t('installer.serviceReady') : t('installer.serviceOffline')}
                    </span>
                </div>

                <div className="connection-hero-icon"><TvIcon className="h-8 w-8" /></div>
                <h1 id="connection-title" className="connection-title">{t('installer.connectToTV')}</h1>
                <p className="connection-description">{t('installer.connectionSubtitle')}</p>

                <SavedTvs tvs={savedTvs} found={tvs} onConnect={connectToKnown} disabled={isConnecting || !serviceConnected} />
                <TvFinder onConnect={address => { setIp(address); setInvalid(false); }} skip={savedTvs.map(tv => tv.id).concat(savedTvs.map(tv => tv.ip))} />

                <label className="connection-label" htmlFor="tv-ip-address">{t('installer.ipAddress')}</label>
                <div className={`connection-input-wrap ${invalid ? 'dash-input-invalid' : ''}`}>
                    <span className="connection-input-icon" aria-hidden="true">IP</span>
                    <input
                        id="tv-ip-address"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck="false"
                        value={ip}
                        onInput={(event) => {
                            setIp(event.currentTarget.value);
                            setInvalid(false);
                        }}
                        onBlur={() => setInvalid(!!ip.trim() && !isIpv4(ip.trim().replace(/,/g, '.')))}
                        onKeyDown={(event) => {
                            if (event.keyCode === 13 || event.keyCode === 65376) connectToTv();
                        }}
                        placeholder="192.168.1.25"
                        aria-invalid={invalid ? 'true' : undefined}
                        aria-describedby="tv-ip-help"
                    />
                </div>
                <p id="tv-ip-help" className={`connection-help ${invalid ? 'dash-field-error' : ''}`} role={invalid ? 'alert' : undefined}>
                    {t(invalid ? 'dashboard.ipInvalid' : 'installer.ipAddressHint')}
                </p>

                <button
                    type="button"
                    disabled={!canConnect}
                    aria-busy={isConnecting}
                    className={`connection-button ${canConnect ? 'can-connect' : ''}`}
                    onClick={connectToTv}
                >
                    {isConnecting ? <ArrowPathIcon className="connection-spinner h-5 w-5" /> : <span>{t('installer.connectToTV')}</span>}
                    {!isConnecting && <ArrowRightIcon className="h-5 w-5" />}
                </button>

                <div className="connection-card-footer">
                    <span className="connection-footer-dot" />
                    <span>{t('installer.sameNetworkHint')}</span>
                </div>
                <button
                    type="button"
                    className="connection-guide-link"
                    onClick={() => loc.route('/ui/dist/index.html/guide')}
                >
                    {t('setupGuide.openGuide')}
                    <ArrowRightIcon className="h-4 w-4" />
                </button>
                {isConnecting && <p className="connection-live-status" aria-live="polite">{t(`connection.${connection.status}`)}</p>}
            </div>
            <aside className="find-side" aria-labelledby="find-side-title">
                <h2 id="find-side-title">{t('discovery.pc.title')}</h2>
                <p className="find-side-text">{t('discovery.pc.text')}</p>
                <PcAddress />
                <ol className="find-side-steps">
                    {['open', 'enter', 'restart'].map(id => <li key={id}>{t(`discovery.pc.steps.${id}`)}</li>)}
                </ol>
            </aside>
            <ProjectLinks />
            </div>
        </section>
    );
}
