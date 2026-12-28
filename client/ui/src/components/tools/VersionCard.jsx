import { ArrowPathIcon, ArrowTopRightOnSquareIcon, SparklesIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { FocusButton } from '../Item.jsx';
import { Events } from '../WebSocketClient.js';
import ToolCard from './ToolCard.jsx';

export default function VersionCard() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [checking, setChecking] = useState(false);
    const { appInfo, serviceConnected } = state.sharedData;
    const update = appInfo && appInfo.update;
    const result = !appInfo ? null : update ? 'available' : appInfo.failed ? 'failed' : appInfo.checkedAt ? 'latest' : null;

    function check() {
        // Two answers come back: what is known now, and what GitHub said.
        if (!state.client.send({ type: Events.AppInfo, payload: { force: true } })) return;
        setChecking(true);
        setTimeout(() => setChecking(false), 2500);
    }

    return (
        <ToolCard id="version" icon={<SparklesIcon />} title={t('version.title')} text={t('version.text')}>
            <dl className="tool-facts">
                <div><dt>{t('version.installed')}</dt><dd>{appInfo ? appInfo.version : '–'}</dd></div>
                <div><dt>{t('about.service')}</dt><dd>{t(serviceConnected ? 'installer.serviceReady' : 'installer.serviceOffline')}</dd></div>
            </dl>
            {result && <p className={result === 'available' ? 'tool-note' : 'tool-help'} role="status">{t(`version.${result}`, { version: update && update.version })}</p>}
            <div className="tool-actions">
                {update && (
                    <a className="market-button market-button-install" href={update.url} target="_blank" rel="noopener noreferrer">
                        <span>{t('version.download')}</span><ArrowTopRightOnSquareIcon />
                    </a>
                )}
                <FocusButton className="market-button" focusKey="version-check" disabled={!serviceConnected || checking} onClick={check}>
                    <ArrowPathIcon className={checking ? 'dash-spinner' : ''} /><span>{t('version.check')}</span>
                </FocusButton>
            </div>
        </ToolCard>
    );
}
