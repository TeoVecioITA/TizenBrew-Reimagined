import { ArrowPathIcon, BookOpenIcon, CheckIcon, SignalIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import CopyValue from '../guide/CopyValue.jsx';
import { Events } from '../WebSocketClient.js';
import ToolDialog, { DialogButton } from './ToolDialog.jsx';
import '../../styles/guide.css';

const steps = ['network', 'tv', 'developer', 'host', 'port'];

/** Follows the way from this computer to the TV, and tells at which step it ends. */
export default function ConnectionCheck() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { connectionCheck, problem } = state.sharedData;
    if (!connectionCheck || problem) return null;
    return <CheckDialog ip={connectionCheck.ip} client={state.client} onClose={() => dispatch({ type: 'SET_TOOLS', payload: { connectionCheck: null } })} />;
}

function CheckDialog({ ip, client, onClose }) {
    const { t } = useTranslation();
    const loc = useLocation();
    const [result, setResult] = useState(null);
    const [round, setRound] = useState(0);

    useEffect(() => {
        let isOpen = true;
        setResult(null);
        client.ask(Events.ConnectionCheck, { ip }, 20000).then(answer => { if (isOpen) setResult(answer); });
        return () => { isOpen = false; };
    }, [round]);

    const failed = !!result && !result.steps;
    const found = !result || failed ? null : result.problem || 'none';
    const values = { ip: result && result.ip || ip, address: result && result.address, host: result && result.hostIp, name: result && result.name || 'TV' };
    const stateOf = id => (result && result.steps ? result.steps.filter(step => step.id === id)[0].state : null);

    return (
        <ToolDialog
            name="check"
            title={t(!result ? 'connectionCheck.running' : failed ? 'connectionCheck.unavailable' : `connectionCheck.results.${found}.title`, values)}
            icon={result ? <SignalIcon aria-hidden="true" /> : <ArrowPathIcon className="alert-spin" aria-hidden="true" />}
            tone={!result ? 'info' : found === 'none' ? 'success' : 'warning'}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-check-cancel" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>
                    {found && found !== 'none' && (
                        <DialogButton focusKey="tool-check-guide" onClick={() => { onClose(); loc.route('/ui/dist/index.html/guide'); }}>
                            <BookOpenIcon aria-hidden="true" /><span>{t('alerts.actions.openGuide')}</span>
                        </DialogButton>
                    )}
                    <DialogButton focusKey="tool-check-again" variant="primary" disabled={!result} onClick={() => setRound(round + 1)}>
                        <ArrowPathIcon aria-hidden="true" /><span>{t('connectionCheck.again')}</span>
                    </DialogButton>
                </>
            )}
        >
            {found && <p className="alert-text" role="status">{t(`connectionCheck.results.${found}.text`, values)}</p>}
            {(found === 'host' || found === 'developer') && values.address && <CopyValue value={values.address} />}
            <ol className="final-steps">
                {steps.map((id, index) => {
                    const step = stateOf(id);
                    return (
                        <li key={id} className={step === 'ok' ? 'is-finished' : step === 'failed' ? 'is-wrong' : ''}>
                            <span className="final-mark" aria-hidden="true">{step === 'ok' ? <CheckIcon /> : step === 'failed' ? <XMarkIcon /> : index + 1}</span>
                            <span>{t(`connectionCheck.steps.${id}`)}{step && <span className="market-hidden"> {t(`connectionCheck.states.${step}`)}</span>}</span>
                        </li>
                    );
                })}
            </ol>
        </ToolDialog>
    );
}

export function ConnectionCheckButton({ ip, disabled }) {
    const { dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    return (
        <button type="button" className="connection-guide-link" disabled={disabled} onClick={() => dispatch({ type: 'SET_TOOLS', payload: { connectionCheck: { ip: ip || null } } })}>
            <SignalIcon className="h-4 w-4" />{t('connectionCheck.action')}
        </button>
    );
}
