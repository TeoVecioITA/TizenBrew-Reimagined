import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CheckCircleIcon,
    ExclamationTriangleIcon,
    LifebuoyIcon,
    LightBulbIcon,
} from '@heroicons/react/24/outline';
import '../styles/guide.css';
import PcAddress from '../components/discovery/PcAddress.jsx';
import TvFinder from '../components/discovery/TvFinder.jsx';
import FinalCheck from '../components/tools/FinalCheck.jsx';
import CopyValue from '../components/guide/CopyValue.jsx';
import GuideVisual from '../components/guide/GuideVisual.jsx';
import IpMap from '../components/guide/IpMap.jsx';
import StepList from '../components/guide/StepList.jsx';
import Troubleshooting from '../components/guide/Troubleshooting.jsx';
import useGuideProgress from '../components/guide/useGuideProgress.js';
import { GuideButton, GuideLink, ReadingStop, scrollGuideTo } from '../components/guide/focus.jsx';
import { INSTALLER_ROUTE, LINKS, STEPS } from '../components/guide/steps.js';

export default function SetupGuide() {
    const { t } = useTranslation();
    const loc = useLocation();
    const card = useRef(null);
    const mounted = useRef(false);
    const { step, done, goTo, complete, reset } = useGuideProgress();
    const [openTrouble, setOpenTrouble] = useState(null);
    const { key, icon: StepIcon, optional, ipMap, actions, tips = [], help } = STEPS[step];
    const isLast = step === STEPS.length - 1;
    const text = `setupGuide.steps.${key}`;

    useEffect(() => {
        if (mounted.current) {
            scrollGuideTo(card.current, true, true);
            setFocus('guide-step-title');
        } else {
            mounted.current = true;
            setFocus('guide-title');
        }
    }, [step]);

    function openInstaller() {
        loc.route(INSTALLER_ROUTE);
    }

    function next() {
        complete(isLast ? step : step + 1);
        if (isLast) openInstaller();
    }

    function showHelp(id) {
        if (id) setOpenTrouble(id);
        // Wait for the panel to open: until then the page may be too short to scroll that far.
        setTimeout(() => {
            setFocus(id ? `guide-help-${id}` : 'guide-help');
            scrollGuideTo(document.getElementById(id ? `guide-help-button-${id}` : 'guide-help-title'), true);
        }, 0);
    }

    return (
        <main className="guide-page" aria-labelledby="guide-title">
            <div className="guide-shell">
                <GuideButton className="guide-back" onClick={openInstaller}>
                    <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" /> {t('setupGuide.backToInstaller')}
                </GuideButton>

                <header className="guide-header">
                    <ReadingStop as="h1" id="guide-title" focusKey="guide-title" domFocus={true}>{t('setupGuide.title')}</ReadingStop>
                    <p>{t('setupGuide.intro')}</p>
                    <p className="guide-credit">
                        <span>{t('setupGuide.credit')}</span>
                        <GuideLink href={LINKS.notion} className="guide-link">{t('setupGuide.original')}</GuideLink>
                        <GuideLink href={LINKS.discord} className="guide-link">{t('setupGuide.discord')}</GuideLink>
                    </p>
                </header>

                {step === 0 && (
                    <ReadingStop as="dl" className="guide-facts">
                        {['what', 'tvs', 'need'].map(id => (
                            <div key={id}>
                                <dt>{t(`setupGuide.facts.${id}.title`)}</dt>
                                <dd>{t(`setupGuide.facts.${id}.text`)}</dd>
                            </div>
                        ))}
                    </ReadingStop>
                )}

                <div className="guide-layout">
                    <StepList step={step} done={done} onSelect={goTo} onHelp={() => showHelp()} onReset={() => { reset(); setFocus('guide-step-title'); }} />

                    <div className="guide-content">
                        <article ref={card} className="guide-card" key={key} aria-labelledby="guide-step-title">
                            <div className="guide-card-heading">
                                <span className="guide-card-icon"><StepIcon className="h-6 w-6" aria-hidden="true" /></span>
                                <div>
                                    <p className="guide-kicker">
                                        {t('setupGuide.stepLabel', { current: step + 1, total: STEPS.length })}
                                        {optional && <span className="guide-optional">{t('setupGuide.optional')}</span>}
                                    </p>
                                    <ReadingStop as="h2" id="guide-step-title" focusKey="guide-step-title" domFocus={true}>{t(`${text}.title`)}</ReadingStop>
                                </div>
                            </div>
                            <p className="guide-description">{t(`${text}.description`)}</p>

                            {ipMap && <IpMap active={ipMap} />}

                            <ol className="guide-actions">
                                {actions.map(({ id, visual, copy, pcAddress, tvFinder, finalCheck, openInstaller: canOpen }, index) => (
                                    <li key={id}>
                                        <span className="guide-action-number" aria-hidden="true">{index + 1}</span>
                                        <div className="guide-action-body">
                                            <ReadingStop>
                                                <strong>{t(`${text}.actions.${id}.title`)}</strong>
                                                <p>{t(`${text}.actions.${id}.text`)}</p>
                                                {visual && <GuideVisual name={visual} />}
                                            </ReadingStop>
                                            {copy && <CopyValue value={copy} />}
                                            {pcAddress && <PcAddress />}
                                            {tvFinder && <TvFinder onConnect={openInstaller} />}
                                            {finalCheck && <FinalCheck />}
                                            {canOpen && (
                                                <GuideButton className="guide-small-button guide-open-installer" onClick={openInstaller}>
                                                    {t('setupGuide.openInstaller')} <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                                                </GuideButton>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ol>

                            {tips.map(({ id, warn }) => (
                                <ReadingStop key={id} className={`guide-tip ${warn ? 'guide-tip-warn' : ''}`}>
                                    {warn ? <ExclamationTriangleIcon className="h-5 w-5" aria-hidden="true" /> : <LightBulbIcon className="h-5 w-5" aria-hidden="true" />}
                                    <p>{t(`${text}.tips.${id}`)}</p>
                                </ReadingStop>
                            ))}

                            {help.length > 0 && (
                                <div className="guide-related">
                                    <span>{t('setupGuide.troubleshooting.related')}</span>
                                    {help.map(id => (
                                        <GuideButton key={id} className="guide-small-button" onClick={() => showHelp(id)}>
                                            <LifebuoyIcon className="h-4 w-4" aria-hidden="true" /> {t(`setupGuide.troubleshooting.${id}.title`)}
                                        </GuideButton>
                                    ))}
                                </div>
                            )}

                            <div className="guide-controls">
                                {step > 0 && (
                                    <GuideButton className="guide-prev" onClick={() => goTo(step - 1)}>
                                        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" /> {t('setupGuide.previous')}
                                    </GuideButton>
                                )}
                                <span className="guide-controls-space" />
                                {optional && (
                                    <GuideButton className="guide-skip" onClick={() => (isLast ? openInstaller() : goTo(step + 1))}>
                                        {t('setupGuide.skipOptional')}
                                    </GuideButton>
                                )}
                                <GuideButton className="guide-next" onClick={next}>
                                    {t(isLast ? 'setupGuide.finish' : 'setupGuide.next')}
                                    {isLast ? <CheckCircleIcon className="h-5 w-5" aria-hidden="true" /> : <ArrowRightIcon className="h-5 w-5" aria-hidden="true" />}
                                </GuideButton>
                            </div>
                        </article>

                        <Troubleshooting open={openTrouble} onToggle={setOpenTrouble} />
                        <p className="guide-note">{t('setupGuide.visualNote')}</p>
                    </div>
                </div>
            </div>
        </main>
    );
}
