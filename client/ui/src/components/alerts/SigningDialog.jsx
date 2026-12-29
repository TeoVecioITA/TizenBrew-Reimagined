import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { ArrowPathIcon, ArrowTopRightOnSquareIcon, ComputerDesktopIcon, KeyIcon, ShieldCheckIcon } from '@heroicons/react/24/solid';
import SignInQrCode from '../../assets/signInQrCode.png';
import { GlobalStateContext } from '../ClientContext.jsx';
import Modal, { DialogButton } from './Modal.jsx';
import { Steps } from './ProblemDialog.jsx';
import { appName, isPhone, isTV, textValues } from './problems.js';

const SIGN_IN_URL = 'https://account.samsung.com/mobile/account/check.do?serviceID=v285zxnl3h&actionID=StartOAuth2&accessToken=Y&redirect_uri=http://localhost:4794/signin/callback';

function getTvIp() {
    try { return webapis.network.getIp(); }
    catch (_) { return null; }
}

export default function SigningDialog() {
    const { state } = useContext(GlobalStateContext);
    const { problem, qrCodeShow, certificateReady } = state.sharedData;
    if (problem) return null;
    if (qrCodeShow && isPhone) return <PhoneSignIn />;
    if (qrCodeShow) return isTV ? <TvSignIn /> : <DesktopSignIn />;
    return certificateReady ? <CertificateReady authorReused={certificateReady.authorReused} /> : null;
}

function ReuseNote({ textKey = isTV ? 'signing.reuseNoteTv' : 'signing.reuseNote' }) {
    const { t } = useTranslation();
    return (
        <p className="alert-notice">
            <KeyIcon aria-hidden="true" />
            <span>{t(textKey)}</span>
        </p>
    );
}

// Samsung sends the answer to the computer, so a phone cannot finish the sign-in.
function PhoneSignIn() {
    const { dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const close = () => dispatch({ type: 'SET_QR_CODE', payload: false });

    return (
        <Modal
            name="signing"
            title={t('signing.title')}
            icon={<ComputerDesktopIcon aria-hidden="true" />}
            initialFocus="alert-signing-close"
            onClose={close}
            footer={<DialogButton focusKey="alert-signing-close" onClick={close}>{t('alerts.actions.understood')}</DialogButton>}
        >
            <p className="alert-text">{t('phone.signIn')}</p>
        </Modal>
    );
}

function DesktopSignIn() {
    const { dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [waiting, setWaiting] = useState(false);
    const close = () => dispatch({ type: 'SET_QR_CODE', payload: false });

    return (
        <Modal
            name="signing"
            title={t(waiting ? 'signing.waitingTitle' : 'signing.title')}
            icon={waiting ? <ArrowPathIcon className="alert-spin" aria-hidden="true" /> : <KeyIcon aria-hidden="true" />}
            initialFocus="alert-signing-open"
            closeOnBackdrop={false}
            onClose={close}
            footer={(
                <>
                    <DialogButton focusKey="alert-signing-close" onClick={close}>{t('alerts.actions.close')}</DialogButton>
                    <DialogButton
                        focusKey="alert-signing-open"
                        variant={waiting ? 'secondary' : 'primary'}
                        onClick={() => {
                            window.open(SIGN_IN_URL, '_blank');
                            setWaiting(true);
                        }}
                    >
                        <ArrowTopRightOnSquareIcon aria-hidden="true" />
                        <span>{t(waiting ? 'signing.openAgain' : 'signing.signIn')}</span>
                    </DialogButton>
                </>
            )}
        >
            <div aria-live="polite">
                <p className="alert-text">{t(waiting ? 'signing.waitingText' : 'signing.why')}</p>
                <Steps items={t(waiting ? 'signing.waitingSteps' : 'signing.steps', { returnObjects: true })} />
            </div>
            <ReuseNote />
        </Modal>
    );
}

function TvSignIn() {
    const { dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const ip = getTvIp() || t('signing.tvIpUnknown');
    const close = () => dispatch({ type: 'SET_QR_CODE', payload: false });

    return (
        <Modal
            name="signing"
            title={t('signing.title')}
            icon={<KeyIcon aria-hidden="true" />}
            initialFocus="alert-signing-close"
            onClose={close}
            footer={<DialogButton focusKey="alert-signing-close" onClick={close}>{t('alerts.actions.close')}</DialogButton>}
        >
            <p className="alert-text">{t('signing.why')}</p>
            <div className="alert-qr-layout">
                <img className="alert-qr" src={SignInQrCode} alt={t('signing.qrAlt')} />
                <Steps items={t('signing.tvSteps', { ip, returnObjects: true })} />
            </div>
            <ReuseNote />
        </Modal>
    );
}

function CertificateReady({ authorReused }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { client } = state;
    const canRetry = !!client && client.canContinue();
    const values = textValues(t, { app: appName(client?.continuesReinstall() ? client.removedApp : client?.job) });
    const close = () => dispatch({ type: 'SET_CERTIFICATE_READY', payload: null });

    return (
        <Modal
            name="certificate"
            title={t('signing.readyTitle')}
            tone="success"
            icon={<ShieldCheckIcon aria-hidden="true" />}
            initialFocus={canRetry ? 'alert-certificate-install' : 'alert-certificate-close'}
            onClose={close}
            footer={(
                <>
                    <DialogButton focusKey="alert-certificate-close" onClick={close}>{t(canRetry ? 'alerts.actions.notNow' : 'alerts.actions.understood')}</DialogButton>
                    {canRetry && (
                        <DialogButton
                            focusKey="alert-certificate-install"
                            variant="primary"
                            onClick={() => {
                                close();
                                client.continueInstall();
                            }}
                        >
                            <span>{t('signing.installNow', values)}</span>
                        </DialogButton>
                    )}
                </>
            )}
        >
            <p className="alert-text">{t(canRetry ? 'signing.readyTextRetry' : 'signing.readyText', values)}</p>
            <ReuseNote textKey={authorReused === true ? 'signing.authorReused' : authorReused === false ? 'signing.authorNew' : undefined} />
        </Modal>
    );
}
