import { CheckIcon, ClipboardDocumentCheckIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { useContext } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { isPhone } from '../alerts/problems.js';
import { GlobalStateContext } from '../ClientContext.jsx';
import { Events } from '../WebSocketClient.js';
import '../../styles/tools.css';

// How many of the two steps on the TV are finished in each state.
const progress = { restart: 1, done: 2 };

export default function FinalCheck() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { finalCheck } = state.sharedData;
    if (!finalCheck.active || isPhone) return null;
    const finished = progress[finalCheck.state] || 0;
    const isDone = finalCheck.state === 'done';

    return (
        <section className={`tool-card final-check ${isDone ? 'is-done' : ''}`} aria-labelledby="final-check-title">
            <div className="tool-head">
                <span className="tool-icon" aria-hidden="true"><ClipboardDocumentCheckIcon /></span>
                <div className="tool-copy">
                    <h2 id="final-check-title">{t('finalCheck.title')}</h2>
                    <p role="status">{t(`finalCheck.states.${finalCheck.state}`)}</p>
                </div>
                <button type="button" className="tool-icon-button" aria-label={t('finalCheck.close')} onClick={() => state.client.send({ type: Events.FinalCheck, payload: { active: false } })}>
                    <XMarkIcon />
                </button>
            </div>
            <ol className="final-steps">
                {['host', 'restart'].map((step, index) => {
                    const isFinished = finished > index;
                    return (
                        <li key={step} className={isFinished ? 'is-finished' : finished === index ? 'is-next' : ''}>
                            <span className="final-mark" aria-hidden="true">{isFinished ? <CheckIcon /> : index + 1}</span>
                            <span>{t(`finalCheck.steps.${step}`)}{isFinished && <span className="market-hidden"> {t('finalCheck.finished')}</span>}</span>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
