import { ClipboardDocumentCheckIcon, ClipboardDocumentIcon, ClipboardDocumentListIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { FocusButton } from '../Item.jsx';
import { Events } from '../WebSocketClient.js';
import { copyText } from '../alerts/ProblemDialog.jsx';
import ToolCard from './ToolCard.jsx';

export default function DiagnosticsCard() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [text, setText] = useState(null);
    const [status, setStatus] = useState('idle');
    const { serviceConnected } = state.sharedData;

    async function prepare() {
        setStatus('loading');
        const result = await state.client.ask(Events.Diagnostics, undefined, 20000);
        setText(result.text || null);
        setStatus(result.text ? 'idle' : 'unavailable');
    }

    function copy() {
        copyText(text).then(() => setStatus('copied'), () => setStatus('failed'));
    }

    return (
        <ToolCard id="diagnostics" icon={<ClipboardDocumentListIcon />} title={t('diagnostics.title')} text={t('diagnostics.text')}>
            {status === 'unavailable' && <p className="tool-error" role="alert">{t('diagnostics.unavailable')}</p>}
            {text && (
                <>
                    <p className="tool-help">{t('diagnostics.check')}</p>
                    <pre className="tool-log" tabIndex="0" aria-label={t('diagnostics.title')}>{text}</pre>
                </>
            )}
            <div className="tool-actions">
                {text && (
                    <FocusButton className="market-button market-button-install" focusKey="diagnostics-copy" onClick={copy}>
                        {status === 'copied' ? <ClipboardDocumentCheckIcon /> : <ClipboardDocumentIcon />}
                        <span aria-live="polite">{t(status === 'copied' || status === 'failed' ? `alerts.copy.${status}` : 'diagnostics.copy')}</span>
                    </FocusButton>
                )}
                <FocusButton className="market-button" focusKey="diagnostics-prepare" disabled={!serviceConnected || status === 'loading'} onClick={prepare}>
                    <span>{t(text ? 'diagnostics.again' : 'diagnostics.prepare')}</span>
                </FocusButton>
            </div>
        </ToolCard>
    );
}
