import { useContext } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import { isTv, keepNativeKeys } from '../components/useInstaller.js';
import TBLogo from '../assets/tizenbrew.svg';
import '../styles/dashboard.css';

function read(getValue) {
    try { return getValue(); } catch (_) { return null; }
}

export default function About() {
    const { t } = useTranslation();
    const { state } = useContext(GlobalStateContext);
    const { connectedToTV, connection, serviceConnected } = state.sharedData;
    const details = isTv ? [
        ['about.appVersion', read(() => tizen.application.getCurrentApplication().appInfo.version)],
        ['about.tizenVersion', read(() => tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version'))],
        ['about.tvModel', read(() => tizen.systeminfo.getCapability('http://tizen.org/system/model_name'))]
    ] : [
        ['about.service', t(serviceConnected ? 'installer.serviceReady' : 'installer.serviceOffline')],
        ['about.connectedTv', connectedToTV && connection.ip ? connection.ip : t('about.noTv')]
    ];

    return (
        <main className={`dash-page ${isTv ? 'is-tv' : ''}`} onKeyDown={keepNativeKeys}>
            <section className="dash-panel dash-about" aria-labelledby="about-title">
                <img src={TBLogo} className="dash-about-logo" alt="" />
                <h1 id="about-title">{t('about.title')}</h1>
                <p className="dash-panel-text">{t('about.description')}</p>
                <dl className="dash-details">
                    {details.map(([label, value]) => (
                        <div key={label}>
                            <dt>{t(label)}</dt>
                            <dd>{value || t('about.unknown')}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </main>
    );
}
