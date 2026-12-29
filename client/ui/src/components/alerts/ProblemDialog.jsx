import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { ArrowPathIcon, ArrowTopRightOnSquareIcon, BookOpenIcon, BugAntIcon, ChevronDownIcon, ClipboardDocumentCheckIcon, ClipboardDocumentIcon, KeyIcon, SignalIcon, TrashIcon } from '@heroicons/react/24/solid';
import { GlobalStateContext } from '../ClientContext.jsx';
import AlertIcon from './AlertIcon.jsx';
import Modal, { DialogButton } from './Modal.jsx';
import { isTV, isConnectionProblem, problemInfo, problemKey, removedKey, downloadPage, textValues } from './problems.js';
import { reportUrl } from './report.js';

const TIZENBREW_ID = 'xvvl3S1bvH';

const actionIcons = {
    reinstall: TrashIcon,
    signInAgain: KeyIcon,
    openSignIn: KeyIcon,
    retry: ArrowPathIcon,
    checkConnection: SignalIcon,
    openGuide: BookOpenIcon,
    openDownload: ArrowTopRightOnSquareIcon
};

// Removing the installer from the TV while it runs there would also remove what has to install it again.
function isRunningApp(packageId) {
    if (!isTV) return false;
    try { return tizen.application.getCurrentApplication().appInfo.packageId === packageId; }
    catch (_) { return false; }
}

export function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
        const field = document.createElement('textarea');
        field.value = text;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(field);
        if (copied) resolve();
        else reject(new Error('copy failed'));
    });
}

export default function ProblemDialog() {
    const { state } = useContext(GlobalStateContext);
    const { problem } = state.sharedData;
    // The key resets the opened details when another problem takes the place of this one.
    return problem ? <Problem key={problem.id} problem={problem} /> : null;
}

function Problem({ problem }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const [showDetails, setShowDetails] = useState(false);
    const [copyState, setCopyState] = useState('idle');
    const rawRef = useRef(null);
    const { client } = state;
    const { code, context, detail } = problem;
    const info = problemInfo(code);
    const values = textValues(t, context);
    const isCurrent = !!client && client.canActOn(problem);
    const isMismatch = code === 'AUTHOR_CERT_MISMATCH';
    // A mismatch proves that the old version is still on the TV, whatever the uninstall command answered.
    const isRemoved = context.removed === true && !isMismatch;
    const isTvReady = isTV || state.sharedData.connectedToTV;

    const isAvailable = {
        reinstall: isCurrent && !!context.packageId && !isRunningApp(context.packageId),
        signInAgain: true,
        retry: isCurrent && (isRemoved || client.canRetry()),
        openSignIn: true,
        checkConnection: !isTV,
        openGuide: true,
        openDownload: !!downloadPage(code, context.repo)
    };
    const possibleActions = !isRemoved || info.actions.includes('retry') ? info.actions
        : info.actions.includes('signInAgain') ? ['signInAgain', 'retry'] : ['retry'];
    const actions = possibleActions.filter(action => isAvailable[action]);
    const canReinstall = actions.includes('reinstall');
    const stepsKey = isMismatch && !canReinstall ? 'alerts.removeByHand.steps'
        : isRemoved && !isAvailable.retry ? 'alerts.removed.startAgainSteps'
            : isRemoved && isConnectionProblem(code) ? 'alerts.removed.reconnectSteps'
                : problemKey(code, 'steps');
    const mainSteps = t(stepsKey, { ...values, returnObjects: true });

    useEffect(() => {
        if (showDetails) rawRef.current.scrollIntoView(false);
    }, [showDetails]);

    function close() {
        dispatch({ type: 'CLOSE_PROBLEM' });
    }

    function run(action) {
        close();
        if (action === 'reinstall') client.uninstallAndReinstall(context.packageId);
        else if (action === 'retry') isRemoved ? client.finishReinstall() : client.retryInstall();
        else if (action === 'signInAgain' || action === 'openSignIn') dispatch({ type: 'SET_QR_CODE', payload: true });
        else if (action === 'checkConnection') dispatch({ type: 'SET_TOOLS', payload: { connectionCheck: { ip: context.ip || null } } });
        else if (action === 'openGuide') loc.route('/ui/dist/index.html/guide');
        else if (action === 'openDownload') window.open(downloadPage(code, context.repo), '_blank', 'noopener');
    }

    function copyDetails() {
        copyText([code, detail, JSON.stringify(context)].filter(Boolean).join('\n'))
            .then(() => setCopyState('copied'), () => setCopyState('failed'));
    }

    return (
        <Modal
            name="problem"
            title={t(isRemoved ? removedKey(code, 'title') : problemKey(code, 'title'), values)}
            icon={<AlertIcon name={info.icon} />}
            tone={info.tone || 'error'}
            initialFocus="alert-problem-close"
            onClose={close}
            footer={(
                <>
                    <DialogButton focusKey="alert-problem-close" onClick={close}>
                        {t(actions.length ? 'alerts.actions.notNow' : 'alerts.actions.understood')}
                    </DialogButton>
                    {actions.slice().reverse().map(action => {
                        const Icon = actionIcons[action];
                        const isMain = action === actions[0];
                        return (
                            <DialogButton
                                key={action}
                                focusKey={`alert-problem-${action}`}
                                variant={action === 'reinstall' ? 'danger' : isMain ? 'primary' : 'secondary'}
                                disabled={action === 'retry' && isRemoved && !isTvReady}
                                onClick={() => run(action)}
                            >
                                <Icon aria-hidden="true" />
                                <span>{t(`alerts.actions.${action}`)}</span>
                            </DialogButton>
                        );
                    })}
                </>
            )}
        >
            {/* The usual causes may say that nothing changed on the TV, which is not true here. */}
            {isRemoved ? (
                <>
                    <p className="alert-text">{t(removedKey(code, 'text'), values)}</p>
                    <p className="alert-text">{t('alerts.removed.reason', { reason: t(problemKey(code, 'title'), values) })}</p>
                </>
            ) : <p className="alert-text">{t(problemKey(code, 'cause'), values)}</p>}

            <h3 className="alert-subtitle">{t('alerts.whatToDo')}</h3>
            <Steps items={mainSteps} />

            {canReinstall && (
                <>
                    <p className="alert-notice alert-notice-danger">
                        <TrashIcon aria-hidden="true" />
                        <span>{t(context.packageId === TIZENBREW_ID ? 'alerts.dataLossTizenBrew' : 'alerts.dataLoss', values)}</span>
                    </p>
                    <h3 className="alert-subtitle">{t('alerts.removeByHand.title')}</h3>
                    <Steps items={t('alerts.removeByHand.steps', { ...values, returnObjects: true })} compact />
                </>
            )}
            {isMismatch && !canReinstall && (
                <p className="alert-notice alert-notice-danger">
                    <TrashIcon aria-hidden="true" />
                    <span>{t(isRunningApp(context.packageId) ? 'alerts.removeSelf' : context.packageId === TIZENBREW_ID ? 'alerts.dataLossTizenBrew' : 'alerts.dataLoss', values)}</span>
                </p>
            )}
            {actions.includes('signInAgain') && (
                <p className="alert-notice">
                    <KeyIcon aria-hidden="true" />
                    <span>{t('alerts.signInAgainNote')}</span>
                </p>
            )}

            {detail && (
                <div className="alert-details">
                    <DialogButton
                        focusKey="alert-problem-details"
                        variant="link"
                        aria-expanded={showDetails}
                        aria-controls="alert-problem-raw"
                        onClick={() => setShowDetails(!showDetails)}
                    >
                        <ChevronDownIcon aria-hidden="true" className={showDetails ? 'is-open' : ''} />
                        <span>{t('alerts.technicalDetails')}</span>
                    </DialogButton>
                    {showDetails && (
                        <div ref={rawRef} id="alert-problem-raw" className="alert-details-box">
                            <code>{code}</code>
                            <pre>{detail}</pre>
                            {!isTV && (
                                <DialogButton focusKey="alert-problem-copy" variant="small" onClick={copyDetails}>
                                    {copyState === 'copied' ? <ClipboardDocumentCheckIcon aria-hidden="true" /> : <ClipboardDocumentIcon aria-hidden="true" />}
                                    <span aria-live="polite">{t(`alerts.copy.${copyState}`)}</span>
                                </DialogButton>
                            )}
                        </div>
                    )}
                </div>
            )}
            {!isTV && !info.toast && code !== 'IP_INVALID' && (
                <p className="alert-report">
                    <BugAntIcon aria-hidden="true" />
                    <span>
                        {t('alerts.report.text')}{' '}
                        <a href={reportUrl(problem, { title: t(problemKey(code, 'title'), { ...textValues(t, context), lng: 'en' }), version: state.sharedData.appInfo?.version })} target="_blank" rel="noopener noreferrer">{t('alerts.report.action')}</a>
                    </span>
                </p>
            )}
        </Modal>
    );
}

export function Steps({ items, compact }) {
    if (!Array.isArray(items)) return null;
    return (
        <ol className={`alert-steps ${compact ? 'is-compact' : ''}`}>
            {items.map((item, index) => (
                <li key={index}>
                    <span className="alert-step-number" aria-hidden="true">{index + 1}</span>
                    <span className="alert-step-text">{item}</span>
                </li>
            ))}
        </ol>
    );
}
