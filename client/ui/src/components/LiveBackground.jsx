import { useEffect, useState } from 'preact/hooks';
import '../styles/dashboard.css';

const isTv = typeof tizen !== 'undefined';

// Fixed values instead of random ones, so the page looks the same after every reload.
const bubbles = [
    { left: '6%', size: 14, duration: 27, delay: -4 },
    { left: '17%', size: 7, duration: 21, delay: -13 },
    { left: '28%', size: 20, duration: 34, delay: -22 },
    { left: '41%', size: 9, duration: 24, delay: -7 },
    { left: '55%', size: 6, duration: 19, delay: -16 },
    { left: '66%', size: 16, duration: 31, delay: -2 },
    { left: '78%', size: 8, duration: 23, delay: -18 },
    { left: '87%', size: 22, duration: 36, delay: -11 },
    { left: '95%', size: 10, duration: 26, delay: -20 },
];

export default function LiveBackground() {
    const [hidden, setHidden] = useState(document.hidden);

    useEffect(() => {
        if (isTv) return;
        const update = () => setHidden(document.hidden);
        document.addEventListener('visibilitychange', update);
        return () => document.removeEventListener('visibilitychange', update);
    }, []);

    return (
        <div className={`dash-bg ${isTv ? 'is-static' : ''} ${hidden ? 'is-paused' : ''}`} aria-hidden="true">
            <div className="dash-bg-glow dash-bg-glow-cyan" />
            <div className="dash-bg-glow dash-bg-glow-blue" />
            <div className="dash-bg-glow dash-bg-glow-indigo" />
            {!isTv && bubbles.map(bubble => (
                <span
                    key={bubble.left}
                    className="dash-bg-bubble"
                    style={{
                        left: bubble.left,
                        width: `${bubble.size}px`,
                        height: `${bubble.size}px`,
                        animationDuration: `${bubble.duration}s`,
                        animationDelay: `${bubble.delay}s`
                    }}
                />
            ))}
        </div>
    );
}
