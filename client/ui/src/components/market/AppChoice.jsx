import AppLogo from './AppLogo.jsx';

/** One line of a list where apps are chosen. */
export default function AppChoice({ app, checked, disabled, text, isWarning, onChange }) {
    return (
        <li className={disabled ? 'is-disabled' : ''}>
            <label>
                <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
                <AppLogo app={app} />
                <span className="app-choice-copy">
                    <span className="app-choice-name" dir="auto">{app.name}</span>
                    {text && <span className={`app-choice-text ${isWarning ? 'is-warning' : ''}`}>{text}</span>}
                </span>
            </label>
        </li>
    );
}
