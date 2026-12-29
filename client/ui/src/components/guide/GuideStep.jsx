import { useTranslation } from 'react-i18next';
import { ArrowRightIcon, CheckIcon, ExclamationTriangleIcon, LifebuoyIcon, LightBulbIcon } from '@heroicons/react/24/outline';
import PcAddress from '../discovery/PcAddress.jsx';
import TvFinder from '../discovery/TvFinder.jsx';
import FinalCheck from '../tools/FinalCheck.jsx';
import CopyValue from './CopyValue.jsx';
import GuidePictures from './GuidePictures.jsx';
import { GuideButton, ReadingStop } from './focus.jsx';

/** One numbered step of the page: what to do, then the pictures. */
export default function GuideStep({ number, step, isDone, onToggle, onHelp, onOpenInstaller }) {
    const { t } = useTranslation();
    const { key, optional, actions, tips = [], help } = step;
    const text = `setupGuide.steps.${key}`;

    return (
        <section id={`guide-step-${key}`} className={`guide-step ${isDone ? 'is-done' : ''}`} aria-labelledby={`guide-step-title-${key}`}>
            <ReadingStop as="h3" id={`guide-step-title-${key}`} focusKey={`guide-step-${key}`} domFocus={true}>
                <span className="guide-number">{number}.</span>{t(`${text}.title`)}
                {optional && <span className="guide-optional">{t('setupGuide.optional')}</span>}
            </ReadingStop>
            <p className="guide-description">{t(`${text}.description`)}</p>

            <ul className="guide-actions">
                {actions.map(({ id, pictures, visual, copy, pcAddress, tvFinder, finalCheck, openInstaller }) => (
                    <li key={id}>
                        <ReadingStop>
                            <strong>{t(`${text}.actions.${id}.title`)}</strong>
                            <p>{t(`${text}.actions.${id}.text`)}</p>
                        </ReadingStop>
                        {copy && <CopyValue value={copy} />}
                        {pcAddress && <PcAddress />}
                        {tvFinder && <TvFinder onConnect={onOpenInstaller} />}
                        {finalCheck && <FinalCheck />}
                        {openInstaller && (
                            <GuideButton className="guide-small-button guide-open-installer" onClick={onOpenInstaller}>
                                {t('setupGuide.openInstaller')} <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                            </GuideButton>
                        )}
                        <GuidePictures pictures={pictures} visual={visual} />
                    </li>
                ))}
            </ul>

            {tips.map(({ id, warn }) => (
                <ReadingStop key={id} className={`guide-tip ${warn ? 'guide-tip-warn' : ''}`}>
                    {warn ? <ExclamationTriangleIcon className="h-5 w-5" aria-hidden="true" /> : <LightBulbIcon className="h-5 w-5" aria-hidden="true" />}
                    <p>{t(`${text}.tips.${id}`)}</p>
                </ReadingStop>
            ))}

            <div className="guide-step-end">
                <GuideButton className={`guide-check ${isDone ? 'is-checked' : ''}`} role="checkbox" aria-checked={isDone} onClick={onToggle}>
                    <span className="guide-check-box" aria-hidden="true">{isDone && <CheckIcon />}</span> {t('setupGuide.page.done')}
                </GuideButton>
                {help.map(id => (
                    <GuideButton key={id} className="guide-small-button" onClick={() => onHelp(id)}>
                        <LifebuoyIcon className="h-4 w-4" aria-hidden="true" /> {t(`setupGuide.troubleshooting.${id}.title`)}
                    </GuideButton>
                ))}
            </div>
        </section>
    );
}
