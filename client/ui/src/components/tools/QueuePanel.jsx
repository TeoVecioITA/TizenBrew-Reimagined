import { ArrowPathIcon, CheckCircleIcon, ChevronDownIcon, ClockIcon, ExclamationCircleIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { problemKey, textValues } from '../alerts/problems.js';
import { Events } from '../WebSocketClient.js';
import '../../styles/tools.css';

const icons = { waiting: ClockIcon, running: ArrowPathIcon, done: CheckCircleIcon, failed: ExclamationCircleIcon };

// The apps that are installed one after another, on every page.
export default function QueuePanel() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [open, setOpen] = useState(true);
    const { queue, job, serviceConnected, connectedToTV } = state.sharedData;
    const { items, paused } = queue;
    if (!items.length || !serviceConnected) return null;

    const send = payload => state.client.send({ type: Events.InstallQueue, payload });
    const finished = items.filter(item => item.state === 'done' || item.state === 'failed').length;
    const isFinished = finished === items.length;
    const isRunning = items.some(item => item.state === 'running') || !!job && job.running;

    return (
        <section className="queue-panel" aria-label={t('queue.title')}>
            <div className="queue-head">
                <button type="button" className="queue-toggle" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>
                    <span className="queue-title">{t('queue.title')}</span>
                    <span className="queue-count">{t('queue.progress', { done: finished, total: items.length })}</span>
                    <ChevronDownIcon className={open ? '' : 'is-closed'} aria-hidden="true" />
                </button>
                {isFinished && <button type="button" className="tool-icon-button" aria-label={t('queue.close')} onClick={() => send({ action: 'clear' })}><XMarkIcon /></button>}
            </div>
            {open && (
                <>
                    <ul className="queue-list">
                        {items.map(item => {
                            const Icon = icons[item.state];
                            return (
                                <li key={item.id} className={`is-${item.state}`}>
                                    <Icon className={item.state === 'running' ? 'dash-spinner' : ''} aria-hidden="true" />
                                    <div className="queue-copy">
                                        <p dir="auto">{item.label}{item.tv && <span className="queue-tv"> → {item.tv.name}</span>}</p>
                                        <p className="queue-state">{item.error ? t(problemKey(item.error.code, 'title'), textValues(t, { app: item.label })) : t(`queue.states.${item.state}`)}</p>
                                    </div>
                                    {item.state === 'failed' && (
                                        <button type="button" className="queue-action" aria-label={t('queue.retryApp', { app: item.label })} disabled={!connectedToTV} onClick={() => state.client.queueInstall([{ file: item.file, label: item.label }], item.tv ? [item.tv.id] : undefined)}>{t('queue.retry')}</button>
                                    )}
                                    {item.state === 'waiting' && (
                                        <button type="button" className="tool-icon-button" aria-label={t('queue.removeApp', { app: item.label })} onClick={() => send({ action: 'remove', id: item.id })}><XMarkIcon /></button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {paused && (
                        <div className="queue-paused" role="status">
                            <p>{t(`queue.paused.${paused}`)}</p>
                            <button type="button" className="queue-action" disabled={!connectedToTV || isRunning} onClick={() => send({ action: 'resume' })}>{t('queue.resume')}</button>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
