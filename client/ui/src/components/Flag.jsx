// Drawn here because Windows shows the flag emoji as two letters. All of them are 3:2 and only decorate the name.
function star(cx, cy, radius, turn) {
    const points = [];
    for (let i = 0; i < 10; i++) {
        const length = i % 2 ? radius * 0.382 : radius;
        const angle = turn + i * Math.PI / 5;
        points.push(`${(cx + length * Math.cos(angle)).toFixed(2)},${(cy + length * Math.sin(angle)).toFixed(2)}`);
    }
    return points.join(' ');
}

const rows = (...colors) => colors.map((color, i) => <rect key={i} y={i * 40 / 3} width="60" height="13.4" fill={color} />);
const columns = (...colors) => colors.map((color, i) => <rect key={i} x={i * 20} width="20.1" height="40" fill={color} />);

const flags = {
    en: (
        <>
            <rect width="60" height="40" fill="#012169" />
            <path d="M0 0l60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
            <path d="M0 0l30 20-1.5 2.2-30-20zM60 40L30 20l1.5-2.2 30 20zM60 0L30 20l-1.5-2.2 30-20zM0 40l30-20 1.5 2.2-30 20z" fill="#c8102e" />
            <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="13" />
            <path d="M30 0v40M0 20h60" stroke="#c8102e" strokeWidth="8" />
        </>
    ),
    de: rows('#000', '#d00', '#ffce00'),
    es: (
        <>
            <rect width="60" height="40" fill="#aa151b" />
            <rect y="10" width="60" height="20" fill="#f1bf00" />
        </>
    ),
    fr: columns('#0055a4', '#fff', '#ef4135'),
    it: columns('#009246', '#fff', '#ce2b37'),
    nl: rows('#ae1c28', '#fff', '#21468b'),
    pl: (
        <>
            <rect width="60" height="40" fill="#fff" />
            <rect y="20" width="60" height="20" fill="#dc143c" />
        </>
    ),
    pt: (
        <>
            <rect width="60" height="40" fill="#da291c" />
            <rect width="24" height="40" fill="#046a38" />
            <circle cx="24" cy="20" r="8" fill="#da291c" stroke="#ffe900" strokeWidth="3" />
        </>
    ),
    sr: rows('#c6363c', '#0c4076', '#fff'),
    tr: (
        <>
            <rect width="60" height="40" fill="#e30a17" />
            <circle cx="21" cy="20" r="10" fill="#fff" />
            <circle cx="23.5" cy="20" r="8" fill="#e30a17" />
            <polygon points={star(35, 20, 5.5, Math.PI)} fill="#fff" />
        </>
    ),
    vi: (
        <>
            <rect width="60" height="40" fill="#da251d" />
            <polygon points={star(30, 21, 12.5, -Math.PI / 2)} fill="#ff0" />
        </>
    )
};

// A new language shows its code until its flag is drawn above.
const letters = code => (
    <>
        <rect width="60" height="40" fill="#334155" />
        <text x="30" y="28" fill="#fff" fontSize="23" fontWeight="700" textAnchor="middle">{code.split('-')[0].toUpperCase()}</text>
    </>
);

export default function Flag({ code }) {
    return <svg className="dash-flag" viewBox="0 0 60 40" aria-hidden="true" focusable="false">{flags[code] || letters(code)}</svg>;
}
