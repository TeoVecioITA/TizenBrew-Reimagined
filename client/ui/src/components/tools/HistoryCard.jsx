import { CheckCircleIcon, ClockIcon, ExclamationCircleIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { problemKey, textValues } from '../alerts/problems.js';
import { GlobalStateContext } from '../ClientContext.jsx';
import { FocusButton } from '../Item.jsx';
import { Events } from '../WebSocketClient.js';
import ToolCard from './ToolCard.jsx';

const FEW = 5;

export default function HistoryCard() {
    const { state } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const [showsAll, setShowsAll] = useState(false);
    const { library, serviceConnected } = state.sharedData;
    const { history } = library;
    const time = value => new Date(value).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

    return (
        <ToolCard id="history" icon={<ClockIcon />} title={t('history.title')} text={t('history.text')}>
            {!history.length && <p className="tool-empty">{t('history.empty')}</p>}
            <ul className="tool-list history-list">
                {history.slice(0, showsAll ? history.length : FEW).map((entry, index) => {
                    const app = entry.name || t('alerts.thisApp');
                    return (
                        <li key={`${entry.at}-${index}`}>
                            <span className={`history-mark ${entry.ok ? 'is-ok' : 'is-failed'}`} aria-hidden="true">{entry.ok ? <CheckCircleIcon /> : <ExclamationCircleIcon />}</span>
                            <div className="tool-list-copy">
                                <p className="tool-list-title" dir="auto">{app}{entry.version ? ` ${entry.version}` : ''}</p>
                                <p className="tool-list-text">{entry.ok ? t(entry.kind === 'remove' ? 'installStatus.removed' : 'queue.states.done') : t(problemKey(entry.code, 'title'), { ...textValues(t, { app }), defaultValue: t('queue.states.failed') })}</p>
                                <p className="tool-list-text">{[time(entry.at), entry.tv].filter(Boolean).join(' · ')}</p>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {history.length > 0 && (
                <div className="tool-actions">
                    {history.length > FEW && <FocusButton className="market-button" focusKey="history-all" onClick={() => setShowsAll(!showsAll)}>{t(showsAll ? 'history.less' : 'history.all', { count: history.length })}</FocusButton>}
                    <FocusButton className="market-button" focusKey="history-clear" disabled={!serviceConnected} onClick={() => state.client.send({ type: Events.AppLibrary, payload: { action: 'clear-history' } })}>{t('history.clear')}</FocusButton>
                </div>
            )}
        </ToolCard>
    );
}
