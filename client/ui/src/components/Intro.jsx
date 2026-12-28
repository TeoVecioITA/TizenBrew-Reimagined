import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import logo from '../assets/tizenbrew.svg?raw';
import '../styles/intro.css';

const PLAYED_KEY = 'tizenbrew-intro-played';
const LEAVE_AFTER = 2200;
const LEAVE_TIME = 460;
const STILL_LEAVE_AFTER = 600;
const STILL_LEAVE_TIME = 260;

// The last path of the logo is the word, with this many outlines per letter: T i z e n B r e w.
const OUTLINES = [1, 2, 1, 2, 1, 3, 1, 2, 1];
const paths = logo.match(/<path[^>]*>/g);
const mug = paths.slice(0, -1).join('');
const word = paths[paths.length - 1];
const wordColor = word.match(/fill="([^"]+)"/)[1];
const outlines = word.match(/ d="([^"]+)"/)[1].match(/M[^M]+/g);
const letters = OUTLINES.map((count, index) => {
    const start = OUTLINES.slice(0, index).reduce((sum, value) => sum + value, 0);
    return outlines.slice(start, start + count).join('');
});
const bubbles = [{ x: 62, r: 4 }, { x: 84, r: 6 }, { x: 101, r: 3 }, { x: 74, r: 3 }];

const prefersStill = () => Boolean(window.matchMedia) && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function shouldPlayIntro() {
    try { return sessionStorage.getItem(PLAYED_KEY) !== '1'; } catch (_) { return true; }
}

/** `onLeave` is called when the page underneath starts to show, `onDone` when the intro can be removed. */
export default function Intro({ onLeave, onDone }) {
    const { t } = useTranslation();
    const [isStill] = useState(prefersStill);
    const [flight, setFlight] = useState(null);
    const logoElement = useRef(null);

    // The logo of the header stays hidden until the one of the intro has landed on it.
    useLayoutEffect(() => {
        document.documentElement.classList.add('intro-playing');
        return () => document.documentElement.classList.remove('intro-playing');
    }, []);

    useEffect(() => {
        try { sessionStorage.setItem(PLAYED_KEY, '1'); } catch (_) { }
        const leaveAfter = isStill ? STILL_LEAVE_AFTER : LEAVE_AFTER;
        const leaveTimer = setTimeout(() => {
            const target = document.querySelector('.dash-header-logo img');
            const from = logoElement.current.getBoundingClientRect();
            const to = target && target.getBoundingClientRect();
            const canFly = !isStill && to && to.width > 0 && from.width > 0;
            setFlight(canFly ? `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})` : 'none');
            onLeave();
        }, leaveAfter);
        const doneTimer = setTimeout(onDone, leaveAfter + (isStill ? STILL_LEAVE_TIME : LEAVE_TIME));
        const onKeyDown = event => {
            if ([13, 27, 32].indexOf(event.keyCode) === -1) return;
            // The key must not also press something on the page underneath.
            event.preventDefault();
            event.stopImmediatePropagation();
            onDone();
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            clearTimeout(leaveTimer);
            clearTimeout(doneTimer);
            window.removeEventListener('keydown', onKeyDown, true);
        };
    }, []);

    return (
        <div className={`intro ${isStill ? 'is-still' : ''} ${flight ? 'is-leaving' : ''} ${flight === 'none' ? 'is-fading' : ''}`} onClick={onDone}>
            <div className="intro-background" />
            <p className="sr-only" role="status">TizenBrew Reimagined</p>
            <div className="intro-lockup" style={flight ? { transform: flight } : undefined} aria-hidden="true">
                <svg className="intro-logo" ref={logoElement} viewBox="0 0 648 175" focusable="false">
                    <clipPath id="intro-word"><rect x="150" y="44" width="498" height="90" /></clipPath>
                    <g clipPath="url(#intro-word)" fill={wordColor}>
                        {letters.map((outline, index) => (
                            <path key={index} className="intro-letter" d={outline} style={{ animationDelay: `${420 + index * 35}ms` }} />
                        ))}
                    </g>
                    <g className="intro-mug">
                        {bubbles.map(({ x, r }, index) => (
                            <circle key={x} className="intro-bubble" cx={x} cy="26" r={r} style={{ animationDelay: `${380 + index * 130}ms` }} />
                        ))}
                        <g dangerouslySetInnerHTML={{ __html: mug }} />
                    </g>
                </svg>
                <div className="intro-second">
                    {/* The two movements cancel each other out: the word stands still while its window opens. */}
                    <div className="intro-window">
                        <div className="intro-window-content">
                            <svg viewBox="0 0 466 86" focusable="false">
                                <linearGradient id="intro-light" x1="0" y1="0" x2="1" y2="0">
                                    <stop offset="0" stopColor="#22d3ee" />
                                    <stop offset=".55" stopColor="#60a5fa" />
                                    <stop offset="1" stopColor="#818cf8" />
                                </linearGradient>
                                <text x="0" y="62" textLength="462" fill="url(#intro-light)">Reimagined</text>
                            </svg>
                        </div>
                    </div>
                    <div className="intro-blade"><span className="intro-blade-trail" /><span className="intro-blade-edge" /></div>
                </div>
            </div>
            <button type="button" className="intro-skip" onClick={onDone}>{t('intro.skip')}</button>
        </div>
    );
}
