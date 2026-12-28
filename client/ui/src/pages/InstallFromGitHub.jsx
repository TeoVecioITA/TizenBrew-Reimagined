import { setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import { FocusButton, GitHubMark } from '../components/Item.jsx';
import { Events } from '../components/WebSocketClient.js';
import { homePath, isTv, keepNativeKeys, useInstaller } from '../components/useInstaller.js';
import '../styles/dashboard.css';

const suggestions = ['reisxd/TizenBrew', 'OneLiberty/moonlight-chrome-tizen'];

// Accepts owner/repository or any link to a page of the repository. Returns null when neither fits.
function parseRepository(text) {
    const value = text.trim();
    const path = value
        .replace(/^git@github\.com:/i, '')
        .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
    const parts = path.split(/[?#]/)[0].replace(/\/+$/, '').split('/');
    if (parts.length < 2 || (path === value && parts.length > 2)) return null;
    const owner = parts[0];
    const name = parts[1].replace(/\.git$/i, '');
    if (!/^[a-z\d][a-z\d-]{0,38}$/i.test(owner) || !/^[\w.-]{1,100}$/.test(name) || /^\.{1,2}$/.test(name)) return null;
    return `${owner}/${name}`;
}

export default function InstallFromGitHub() {
    const [name, setName] = useState('');
    const [error, setError] = useState(null);
    const loc = useLocation();
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { busy, start } = useInstaller();
    const { ref, focused } = useFocusable({ focusable: isTv, focusKey: 'dash-repository' });
    const blocked = busy ? 'dashboard.github.busy' : !isTv && !state.sharedData.connectedToTV ? 'dashboard.github.notConnected' : null;

    useEffect(() => {
        if (isTv) setFocus('dash-repository');
        else ref.current.focus();
    }, []);

    // On the TV the text field needs the real focus as well, or the on-screen keyboard does not open.
    useEffect(() => {
        if (!isTv) return;
        if (focused) ref.current.focus();
        else ref.current.blur();
    }, [focused]);

    function submit() {
        if (blocked) return;
        const repository = parseRepository(name);
        if (!repository) {
            setError(name.trim() ? 'dashboard.github.invalid' : 'dashboard.github.required');
            if (isTv) setFocus('dash-repository');
            else ref.current.focus();
            return;
        }
        if (start('github', { type: Events.InstallPackage, payload: { url: repository } })) loc.route(homePath);
    }

    function onInputKeyDown(event) {
        if (!isTv) return;
        if (event.keyCode === 65376) {
            event.preventDefault();
            submit();
        } else if (event.keyCode === 13) {
            // Leave Enter to the TV, which opens the on-screen keyboard with it.
            event.stopPropagation();
        }
    }

    return (
        <main className={`dash-page ${isTv ? 'is-tv' : ''}`} onKeyDown={keepNativeKeys}>
            <form
                className="dash-panel"
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <span className="dash-card-icon"><GitHubMark /></span>
                <h1>{t('installer.installFromGH')}</h1>
                <p className="dash-panel-text">{t('dashboard.github.intro')}</p>

                <label className="dash-label" htmlFor="github-repository">{t('dashboard.github.label')}</label>
                <input
                    ref={ref}
                    id="github-repository"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck="false"
                    value={name}
                    className={`dash-input ${error ? 'dash-input-invalid' : ''} ${isTv && focused ? 'focus' : ''}`}
                    placeholder={t('dashboard.github.placeholder')}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby="github-repository-help"
                    onInput={(event) => {
                        setName(event.currentTarget.value);
                        setError(null);
                    }}
                    onKeyDown={onInputKeyDown}
                />
                <p id="github-repository-help" className={`dash-field-help ${error ? 'dash-field-error' : ''}`} role={error ? 'alert' : undefined}>
                    {t(error || 'installer.githubHint')}
                </p>

                <p className="dash-label" id="github-examples">{t('dashboard.github.examples')}</p>
                <div className="dash-chips" role="group" aria-labelledby="github-examples">
                    {suggestions.map(repository => (
                        <FocusButton
                            key={repository}
                            className="dash-chip"
                            focusKey={`dash-example-${repository}`}
                            onClick={() => {
                                setName(repository);
                                setError(null);
                                if (isTv) setFocus('dash-submit');
                                else ref.current.focus();
                            }}
                        >
                            {repository}
                        </FocusButton>
                    ))}
                </div>

                {blocked && <p className="dash-field-help dash-field-warning" role="status">{t(blocked)}</p>}
                <div className="dash-panel-actions">
                    <FocusButton className="dash-button" focusKey="dash-cancel" onClick={() => loc.route(homePath)}>{t('dashboard.cancel')}</FocusButton>
                    <FocusButton type="submit" className="dash-button dash-button-primary" focusKey="dash-submit" disabled={!!blocked}>{t('dashboard.install')}</FocusButton>
                </div>
            </form>
        </main>
    );
}
