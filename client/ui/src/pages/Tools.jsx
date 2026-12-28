import { useTranslation } from 'react-i18next';
import CertificateCard from '../components/tools/CertificateCard.jsx';
import DiagnosticsCard from '../components/tools/DiagnosticsCard.jsx';
import SavedTvsCard from '../components/tools/SavedTvsCard.jsx';
import VersionCard from '../components/tools/VersionCard.jsx';
import { keepNativeKeys } from '../components/useInstaller.js';
import '../styles/dashboard.css';
import '../styles/market.css';
import '../styles/tools.css';

export default function Tools() {
    const { t } = useTranslation();

    return (
        <main className="dash-page" onKeyDown={keepNativeKeys}>
            <div className="dash-shell">
                <header className="dash-heading">
                    <h1>{t('tools.title')}</h1>
                    <p className="dash-hint">{t('tools.intro')}</p>
                </header>
                <div className="tool-columns">
                    <div><CertificateCard /><VersionCard /></div>
                    <div><SavedTvsCard /><DiagnosticsCard /></div>
                </div>
            </div>
        </main>
    );
}
