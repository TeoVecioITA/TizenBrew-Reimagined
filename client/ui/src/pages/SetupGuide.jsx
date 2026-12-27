import { useState } from 'react';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ArrowDownTrayIcon,
    CheckCircleIcon,
    ClipboardDocumentIcon,
    ComputerDesktopIcon,
    ExclamationTriangleIcon,
    PowerIcon,
    ShieldCheckIcon,
    TvIcon,
    WifiIcon,
} from '@heroicons/react/24/outline';

const steps = [
    { key: 'prepare', icon: WifiIcon },
    { key: 'developerMode', icon: TvIcon },
    { key: 'restart', icon: PowerIcon },
    { key: 'connect', icon: ComputerDesktopIcon },
    { key: 'install', icon: ArrowDownTrayIcon },
    { key: 'restore', icon: ShieldCheckIcon },
    { key: 'extras', icon: ComputerDesktopIcon },
];

export default function SetupGuide() {
    const { t } = useTranslation();
    const loc = useLocation();
    const [step, setStep] = useState(() => {
        try { return Math.min(Number(sessionStorage.getItem('tb-guide-step')) || 0, steps.length - 1); } catch (_) { return 0; }
    });
    const [done, setDone] = useState(() => {
        try { return JSON.parse(sessionStorage.getItem('tb-guide-done') || '[]'); } catch (_) { return []; }
    });
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState(false);
    const key = steps[step].key;
    const StepIcon = steps[step].icon;
    const isDone = done.includes(key);
    const progress = Math.round(((step + 1) / steps.length) * 100);

    function saveProgress(nextStep, nextDone = done) {
        try {
            sessionStorage.setItem('tb-guide-step', String(nextStep));
            sessionStorage.setItem('tb-guide-done', JSON.stringify(nextDone));
        } catch (_) { }
    }

    function markDone() {
        const nextDone = isDone ? done.filter(item => item !== key) : [...done, key];
        setDone(nextDone);
        saveProgress(step, nextDone);
    }

    function navigateStep(nextStep) {
        const bounded = Math.max(0, Math.min(nextStep, steps.length - 1));
        setStep(bounded);
        saveProgress(bounded);
        setCopied(false);
        setCopyError(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function copyIp() {
        try {
            await navigator.clipboard.writeText('127.0.0.1');
            setCopied(true);
            setCopyError(false);
        } catch (_) {
            setCopied(false);
            setCopyError(true);
        }
    }

    return (
        <main className="setup-guide-page" aria-labelledby="setup-guide-title">
            <div className="setup-guide-shell">
                <button type="button" className="setup-guide-back" onClick={() => loc.route('/ui/dist/index.html/desktop')}>
                    <ArrowLeftIcon className="h-4 w-4" /> {t('setupGuide.backToInstaller')}
                </button>

                <header className="setup-guide-header">
                    <span className="setup-guide-eyebrow"><TvIcon className="h-4 w-4" /> {t('setupGuide.eyebrow')}</span>
                    <h1 id="setup-guide-title">{t('setupGuide.title')}</h1>
                    <p>{t('setupGuide.intro')}</p>
                </header>

                <section className="setup-guide-progress" aria-label={t('setupGuide.progressLabel', { current: step + 1, total: steps.length })}>
                    <div className="setup-guide-progress-copy">
                        <span>{t('setupGuide.stepLabel', { current: step + 1, total: steps.length })}</span>
                        <span>{progress}%</span>
                    </div>
                    <div className="setup-guide-progress-track"><span style={{ width: `${progress}%` }} /></div>
                </section>

                <article className="setup-guide-step-card" key={key}>
                    <div className="setup-guide-step-heading">
                        <span className="setup-guide-step-icon"><StepIcon className="h-6 w-6" /></span>
                        <div>
                            <span className="setup-guide-step-kicker">{t('setupGuide.stepLabel', { current: step + 1, total: steps.length })}</span>
                            <h2>{t(`setupGuide.steps.${key}.title`)}</h2>
                        </div>
                    </div>

                    <p className="setup-guide-step-description">{t(`setupGuide.steps.${key}.description`)}</p>

                    <ol className="setup-guide-instructions">
                        {(t(`setupGuide.steps.${key}.items`, { returnObjects: true }) || []).map((item, index) => (
                            <li key={`${key}-${index}`}><span>{index + 1}</span><p>{item}</p></li>
                        ))}
                    </ol>

                    {key === 'developerMode' && (
                        <div className="setup-guide-tip">
                            <ComputerDesktopIcon className="h-5 w-5 shrink-0" />
                            <p>{t('setupGuide.pcIpTip')}</p>
                        </div>
                    )}
                    {key === 'install' && (
                        <div className="setup-guide-tip setup-guide-tip-warn">
                            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
                            <p>{t('setupGuide.certificateTip')}</p>
                        </div>
                    )}
                    {key === 'restore' && (
                        <>
                            <div className="setup-guide-ip-copy">
                                <code>127.0.0.1</code>
                                <button type="button" onClick={copyIp}>
                                    <ClipboardDocumentIcon className="h-4 w-4" />
                                    {copied ? t('setupGuide.copied') : t('setupGuide.copyIp')}
                                </button>
                                {copyError && <span role="status">{t('setupGuide.copyFallback')}</span>}
                            </div>
                            <div className="setup-guide-tip setup-guide-tip-warn">
                                <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
                                <p>{t('setupGuide.rtlTip')}</p>
                            </div>
                        </>
                    )}

                    <button type="button" className={`setup-guide-complete ${isDone ? 'is-complete' : ''}`} onClick={markDone} aria-pressed={isDone}>
                        <CheckCircleIcon className="h-5 w-5" />
                        {isDone ? t('setupGuide.markedDone') : t('setupGuide.markDone')}
                    </button>
                </article>

                <nav className="setup-guide-controls" aria-label={t('setupGuide.navigation')}>
                    <button type="button" className="setup-guide-prev" disabled={step === 0} onClick={() => navigateStep(step - 1)}>
                        <ArrowLeftIcon className="h-4 w-4" /> {t('setupGuide.previous')}
                    </button>
                    {(key === 'restore' || key === 'extras') && !isDone && (
                        <button
                            type="button"
                            className="setup-guide-skip"
                            onClick={() => {
                                const nextDone = [...done, key];
                                setDone(nextDone);
                                saveProgress(step, nextDone);
                                if (key === 'restore') navigateStep(step + 1);
                                else loc.route('/ui/dist/index.html/desktop');
                            }}
                        >
                            {t('setupGuide.skipOptional')}
                        </button>
                    )}
                    {step < steps.length - 1 ? (
                        <button type="button" className="setup-guide-next" disabled={!isDone} onClick={() => navigateStep(step + 1)}>
                            {t('setupGuide.next')} <ArrowRightIcon className="h-4 w-4" />
                        </button>
                    ) : (
                        <button type="button" className="setup-guide-next" disabled={!isDone} onClick={() => loc.route('/ui/dist/index.html/desktop')}>
                            {t('setupGuide.finish')} <CheckCircleIcon className="h-4 w-4" />
                        </button>
                    )}
                </nav>

                <p className="setup-guide-help">{t('setupGuide.help')}</p>
            </div>
        </main>
    );
}
