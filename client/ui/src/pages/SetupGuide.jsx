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
    HomeIcon,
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
const detailIcons = [HomeIcon, WifiIcon, ComputerDesktopIcon, TvIcon, PowerIcon, ShieldCheckIcon, ArrowDownTrayIcon];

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
                            <li key={`${key}-${index}`}>
                                <span className="setup-guide-instruction-markers"><span className="setup-guide-instruction-number">{index + 1}</span><span className="setup-guide-instruction-icon"><DetailIcon index={index} /></span></span>
                                <div className="setup-guide-instruction-copy"><p>{item}</p></div>
                                <figure className="setup-guide-instruction-visual" aria-label={`${t('setupGuide.visualGuide')}: ${t(`setupGuide.steps.${key}.title`)}`}>
                                    <GuideVisual step={key} index={index} />
                                    <figcaption>{t('setupGuide.visualGuide')}</figcaption>
                                </figure>
                            </li>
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

function DetailIcon({ index }) {
    const Icon = detailIcons[index % detailIcons.length];
    return <Icon className="h-4 w-4" aria-hidden="true" />;
}

function GuideVisual({ step, index }) {
    const palette = {
        prepare: ['#38bdf8', '#1d4ed8'], developerMode: ['#a78bfa', '#4f46e5'],
        restart: ['#fb923c', '#c2410c'], connect: ['#34d399', '#047857'],
        install: ['#22d3ee', '#0e7490'], restore: ['#fbbf24', '#b45309'],
        extras: ['#f472b6', '#be185d']
    }[step] || ['#38bdf8', '#1d4ed8'];
    const accent = palette[index % palette.length];
    const isTv = ['developerMode', 'restart', 'restore', 'prepare'].includes(step);
    return (
        <svg viewBox="0 0 320 144" role="img" aria-hidden="true" className="setup-guide-screen-art">
            <defs><linearGradient id={`guide-${step}-${index}`} x1="0" x2="1"><stop stopColor={accent} /><stop offset="1" stopColor={palette[(index + 1) % palette.length]} /></linearGradient></defs>
            <rect x="3" y="3" width="314" height="138" rx="13" fill="#0b1220" stroke="#334155" />
            <rect x="3" y="3" width="314" height="23" rx="13" fill="#182336" />
            <circle cx="17" cy="14" r="3" fill="#fb7185" /><circle cx="28" cy="14" r="3" fill="#fbbf24" /><circle cx="39" cy="14" r="3" fill="#34d399" />
            {isTv ? <>
                <rect x="17" y="37" width="286" height="87" rx="7" fill="#111c2c" />
                <rect x="29" y="48" width="82" height="65" rx="5" fill={`url(#guide-${step}-${index})`} opacity=".88" />
                <rect x="40" y="58" width="60" height="5" rx="2" fill="#e2e8f0" opacity=".85" />
                <rect x="40" y="69" width="48" height="4" rx="2" fill="#dbeafe" opacity=".65" />
                <rect x="40" y="82" width="58" height="16" rx="4" fill="#0b1220" opacity=".72" />
                <rect x="123" y="47" width="159" height="8" rx="4" fill="#cbd5e1" opacity=".88" />
                {[0, 1, 2].map((n) => <g key={n}><rect x="123" y={64 + n * 16} width="159" height="11" rx="4" fill={n === index % 3 ? `url(#guide-${step}-${index})` : '#243247'} opacity={n === index % 3 ? '.9' : '.95'} /><rect x="132" y={67 + n * 16} width="85" height="4" rx="2" fill="#e2e8f0" opacity=".7" /></g>)}
            </> : <>
                <rect x="17" y="37" width="286" height="87" rx="7" fill="#111c2c" />
                <rect x="29" y="47" width="104" height="68" rx="5" fill="#18263a" />
                <rect x="40" y="57" width="82" height="7" rx="3" fill={`url(#guide-${step}-${index})`} />
                {[0, 1, 2].map((n) => <rect key={n} x="40" y={72 + n * 11} width={n === 1 ? 54 : 72} height="4" rx="2" fill="#71839c" opacity=".68" />)}
                <rect x="146" y="47" width="145" height="68" rx="5" fill="#1c2a3e" />
                <rect x="158" y="58" width="91" height="7" rx="3" fill="#dbeafe" opacity=".82" />
                <rect x="158" y="72" width="120" height="17" rx="5" fill="#0b1220" stroke="#3b4b60" />
                <rect x="158" y="96" width="65" height="11" rx="5" fill={`url(#guide-${step}-${index})`} />
            </>}
        </svg>
    );
}
