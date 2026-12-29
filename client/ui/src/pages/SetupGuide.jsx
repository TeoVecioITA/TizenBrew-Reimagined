import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import TBLogo from '../assets/tizenbrew.svg';
import '../styles/guide.css';
import GuideStep from '../components/guide/GuideStep.jsx';
import IpMap from '../components/guide/IpMap.jsx';
import StepList from '../components/guide/StepList.jsx';
import Troubleshooting from '../components/guide/Troubleshooting.jsx';
import useGuideProgress from '../components/guide/useGuideProgress.js';
import { GuideButton, GuideLink, ReadingStop, scrollGuideTo } from '../components/guide/focus.jsx';
import { INSTALLER_ROUTE, LINKS, STEPS } from '../components/guide/steps.js';

const sectionOf = index => document.getElementById(`guide-step-${STEPS[index].key}`);

/** One page to read from top to bottom, like the original on Notion. */
export default function SetupGuide() {
    const { t } = useTranslation();
    const loc = useLocation();
    const page = useRef(null);
    const { step, done, goTo, toggle, reset } = useGuideProgress();
    const [openTrouble, setOpenTrouble] = useState(null);

    const settling = useRef([]);

    function settle() {
        settling.current.forEach(clearTimeout);
        settling.current = [];
    }

    function show(index, instant) {
        settle();
        goTo(index);
        setFocus(`guide-step-${STEPS[index].key}`);
        scrollGuideTo(sectionOf(index), true, instant);
        // The addresses above the step may arrive a moment later and push it down.
        settling.current = [700, 1500].map(delay => setTimeout(() => {
            scrollGuideTo(sectionOf(index), true, true);
            if (delay === 1500) settle();
        }, delay));
    }

    // Whoever moves the page decides where it stays.
    useEffect(() => {
        const node = page.current;
        const events = ['wheel', 'touchstart', 'mousedown', 'keydown'];
        events.forEach(name => node.addEventListener(name, settle));
        return () => {
            settle();
            events.forEach(name => node.removeEventListener(name, settle));
        };
    }, []);

    useEffect(() => {
        if (step > 0) show(step, true);
        else setFocus('guide-title');
    }, []);

    // The step at the top of the window is the one that is being read.
    useEffect(() => {
        const node = page.current;
        let timer = null;
        const update = () => {
            timer = null;
            const line = node.getBoundingClientRect().top + node.clientHeight / 3;
            let current = 0;
            STEPS.forEach((_, index) => { if (sectionOf(index).getBoundingClientRect().top <= line) current = index; });
            if (current !== step) goTo(current);
        };
        const onScroll = () => { if (!timer && !settling.current.length) timer = setTimeout(update, 120); };
        node.addEventListener('scroll', onScroll);
        return () => {
            clearTimeout(timer);
            node.removeEventListener('scroll', onScroll);
        };
    }, [step]);

    const openInstaller = () => loc.route(INSTALLER_ROUTE);

    function restart() {
        settle();
        reset();
        setFocus('guide-title');
        page.current.scrollTop = 0;
    }

    function showHelp(id) {
        settle();
        if (id) setOpenTrouble(id);
        // Wait for the panel to open: until then the page may be too short to scroll that far.
        setTimeout(() => {
            setFocus(id ? `guide-help-${id}` : 'guide-help');
            scrollGuideTo(document.getElementById(id ? `guide-help-button-${id}` : 'guide-help-title'), true);
        }, 0);
    }

    const showStep = (item, index) => (
        <GuideStep
            key={item.key}
            number={index + 1}
            step={item}
            isDone={done.indexOf(item.key) !== -1}
            onToggle={() => toggle(item.key)}
            onHelp={showHelp}
            onOpenInstaller={openInstaller}
        />
    );

    return (
        <main ref={page} className="guide-page" aria-labelledby="guide-title">
            <div className="guide-shell">
                <article className="guide-content">
                    <GuideButton className="guide-back" onClick={openInstaller}>
                        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" /> {t('setupGuide.backToInstaller')}
                    </GuideButton>

                    <img className="guide-logo" src={TBLogo} alt="" />
                    <ReadingStop as="h1" id="guide-title" focusKey="guide-title" domFocus={true}>{t('setupGuide.title')}</ReadingStop>
                    <ReadingStop>
                        <p>{t('setupGuide.page.hello')} <span aria-hidden="true">👋</span></p>
                        <p>{t('setupGuide.intro')}</p>
                        <p>{t('setupGuide.page.why')}</p>
                    </ReadingStop>
                    <p className="guide-credit">
                        <GuideLink href={LINKS.notion} className="guide-link">{t('setupGuide.original')}</GuideLink>
                        <GuideLink href={LINKS.discord} className="guide-link">{t('setupGuide.discord')}</GuideLink>
                    </p>

                    {['what', 'tvs', 'need'].map(id => (
                        <ReadingStop key={id} as="section">
                            <h2>{t(`setupGuide.facts.${id}.title`)}</h2>
                            <blockquote>{t(`setupGuide.facts.${id}.text`)}</blockquote>
                        </ReadingStop>
                    ))}

                    <hr />
                    <h2>{t('setupGuide.page.installation')}</h2>
                    <IpMap />
                    {STEPS.slice(0, -1).map(showStep)}

                    <hr />
                    <h2>{t('setupGuide.page.final')}</h2>
                    {showStep(STEPS[STEPS.length - 1], STEPS.length - 1)}

                    <p className="guide-end">{t('setupGuide.page.end')}</p>
                    <GuideButton className="guide-finish" onClick={openInstaller}>{t('setupGuide.openInstaller')}</GuideButton>

                    <hr />
                    <Troubleshooting open={openTrouble} onToggle={setOpenTrouble} />
                    <p className="guide-note">{t('setupGuide.visualNote')}</p>
                </article>

                <StepList step={step} done={done} onSelect={index => show(index)} onHelp={() => showHelp()} onReset={restart} />
            </div>
        </main>
    );
}
