import { useTranslation } from 'react-i18next';
import { ArrowPathIcon, CheckIcon, LifebuoyIcon } from '@heroicons/react/24/outline';
import { GuideButton } from './focus.jsx';
import { STEPS } from './steps.js';

export default function StepList({ step, done, onSelect, onHelp, onReset }) {
    const { t } = useTranslation();
    const percent = Math.round((done.length / STEPS.length) * 100);
    return (
        <nav className="guide-sidebar" aria-label={t('setupGuide.navigation')}>
            <p className="guide-progress-copy">{t('setupGuide.progress', { done: done.length, total: STEPS.length })}</p>
            <div className="guide-progress-track" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
            <ol className="guide-steps">
                {STEPS.map(({ key, optional }, index) => {
                    const isDone = done.indexOf(key) !== -1;
                    const title = t(`setupGuide.steps.${key}.short`);
                    return (
                        <li key={key}>
                            <GuideButton
                                className={`guide-step-link ${index === step ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                                aria-current={index === step ? 'step' : undefined}
                                aria-label={t(isDone ? 'setupGuide.stepDoneLabel' : 'setupGuide.stepOpenLabel', { number: index + 1, title })}
                                title={title}
                                onClick={() => onSelect(index)}
                            >
                                <span className="guide-step-number">{isDone ? <CheckIcon className="h-4 w-4" /> : index + 1}</span>
                                <span className="guide-step-name">
                                    {title}
                                    {optional && <small>{t('setupGuide.optional')}</small>}
                                </span>
                            </GuideButton>
                        </li>
                    );
                })}
            </ol>
            <div className="guide-sidebar-actions">
                <GuideButton className="guide-small-button" onClick={onHelp}>
                    <LifebuoyIcon className="h-4 w-4" aria-hidden="true" /> {t('setupGuide.troubleshooting.open')}
                </GuideButton>
                {(done.length > 0 || step > 0) && (
                    <GuideButton className="guide-small-button" onClick={onReset}>
                        <ArrowPathIcon className="h-4 w-4" aria-hidden="true" /> {t('setupGuide.restartGuide')}
                    </GuideButton>
                )}
            </div>
        </nav>
    );
}
