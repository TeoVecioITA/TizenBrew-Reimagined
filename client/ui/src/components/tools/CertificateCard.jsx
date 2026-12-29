import { ArrowDownTrayIcon, ArrowPathIcon, ArrowUpTrayIcon, KeyIcon } from '@heroicons/react/24/solid';
import { useContext, useRef, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { readTextFile, saveFile } from '../files.js';
import { FocusButton } from '../Item.jsx';
import { formatDate } from '../market/catalog.js';
import ToolCard from './ToolCard.jsx';
import ToolDialog, { DialogButton, DialogField } from './ToolDialog.jsx';

const MIN_PASSWORD_LENGTH = 8;
const MAX_FILE_SIZE = 1024 * 1024;
const knownErrors = ['NO_CERTIFICATE', 'PASSWORD_SHORT', 'PASSWORD_WRONG', 'FILE_INVALID', 'FILE_TOO_NEW', 'BUSY'];

export default function CertificateCard() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const [dialog, setDialog] = useState(null);
    const [fileError, setFileError] = useState(null);
    const fileInput = useRef(null);
    const { client } = state;
    const { certificate, serviceConnected } = state.sharedData;
    const hasCertificate = !!certificate && certificate.isPresent;
    const date = value => formatDate(value, i18n.language);

    async function openFile(file) {
        if (!file) return;
        setFileError(null);
        const content = await readTextFile(file, MAX_FILE_SIZE);
        if (content === null) setFileError('FILE_INVALID');
        else setDialog({ action: 'import', name: file.name, content });
    }

    function finish(result) {
        setDialog(null);
        if (result.file) saveFile(result.file);
        dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'success', key: result.file ? 'alerts.backupCreated' : 'alerts.backupRestored' } });
    }

    return (
        <ToolCard id="certificate" icon={<KeyIcon />} title={t('certificate.title')} text={t('certificate.text')}>
            {certificate && (
                <dl className="tool-facts">
                    <div><dt>{t('certificate.status')}</dt><dd>{t(hasCertificate ? 'certificate.present' : 'certificate.missing')}</dd></div>
                    {hasCertificate && certificate.validUntil && <div><dt>{t('certificate.validUntil')}</dt><dd>{date(certificate.validUntil)}</dd></div>}
                    {hasCertificate && (
                        <div>
                            <dt>{t('certificate.lastBackup')}</dt>
                            <dd className={certificate.backedUpAt ? '' : 'is-missing'}>{certificate.backedUpAt ? date(certificate.backedUpAt) : t('certificate.never')}</dd>
                        </div>
                    )}
                </dl>
            )}
            {certificate && !hasCertificate && <p className="tool-help">{t('certificate.missingText')}</p>}
            {fileError && <p className="tool-error" role="alert">{t(`certificate.errors.${fileError}`)}</p>}
            <div className="tool-actions">
                <FocusButton className="market-button market-button-install" focusKey="certificate-export" disabled={!serviceConnected || !hasCertificate} onClick={() => setDialog({ action: 'export' })}>
                    <ArrowDownTrayIcon /><span>{t('certificate.export')}</span>
                </FocusButton>
                <FocusButton className="market-button" focusKey="certificate-import" disabled={!serviceConnected} onClick={() => fileInput.current.click()}>
                    <ArrowUpTrayIcon /><span>{t('certificate.import')}</span>
                </FocusButton>
            </div>
            <input
                ref={fileInput}
                type="file"
                accept=".tbcert"
                hidden
                onChange={event => {
                    openFile(event.currentTarget.files[0]);
                    // Without this, choosing the same file again does not fire a change event.
                    event.currentTarget.value = '';
                }}
            />
            {dialog && <PasswordDialog {...dialog} client={client} replaces={hasCertificate} onClose={() => setDialog(null)} onDone={finish} />}
        </ToolCard>
    );
}

/** Asks for a password and saves the backup, wherever it is offered. */
export function BackupDialog({ onClose }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    return (
        <PasswordDialog
            action="export"
            client={state.client}
            onClose={onClose}
            onDone={result => {
                onClose();
                saveFile(result.file);
                dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'success', key: 'alerts.backupCreated' } });
            }}
        />
    );
}

function PasswordDialog({ action, name, content, client, replaces, onClose, onDone }) {
    const { t } = useTranslation();
    const [password, setPassword] = useState('');
    const [repeated, setRepeated] = useState('');
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const isExport = action === 'export';
    const isShort = password.length < MIN_PASSWORD_LENGTH;
    const isDifferent = isExport && repeated !== password;

    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        if (isExport && (isShort || isDifferent)) {
            setError(isShort ? 'PASSWORD_SHORT' : 'PASSWORD_DIFFERENT');
            return;
        }
        setBusy(true);
        setError(null);
        const result = await client.askCertificate({ action, password, content });
        setBusy(false);
        if (result.ok) onDone(result);
        else setError(knownErrors.indexOf(result.error) !== -1 ? result.error : 'UNKNOWN');
    }

    const change = setter => event => {
        setter(event.currentTarget.value);
        setError(null);
    };
    const isRepeatError = error === 'PASSWORD_DIFFERENT';
    const isPasswordError = error === 'PASSWORD_SHORT' || error === 'PASSWORD_WRONG';

    return (
        <ToolDialog
            name="certificate"
            title={t(`certificate.${action}Dialog.title`)}
            icon={<KeyIcon aria-hidden="true" />}
            closeOnBackdrop={false}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-certificate-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="tool-certificate-ok" variant="primary" disabled={busy} onClick={submit}>
                        {busy && <ArrowPathIcon className="dash-spinner" aria-hidden="true" />}
                        <span>{t(`certificate.${action}`)}</span>
                    </DialogButton>
                </>
            )}
        >
            <p className="alert-text">{t(`certificate.${action}Dialog.text`, { file: name })}</p>
            {!isExport && replaces && <p className="alert-notice"><KeyIcon aria-hidden="true" /><span>{t('certificate.importDialog.replaces')}</span></p>}
            <form onSubmit={submit}>
                <DialogField
                    name="password"
                    type="password"
                    autoFocus
                    autoComplete={isExport ? 'new-password' : 'off'}
                    label={t('certificate.password')}
                    help={isExport ? t('certificate.exportDialog.help') : undefined}
                    error={isPasswordError && t(`certificate.errors.${error}`)}
                    value={password}
                    onInput={change(setPassword)}
                />
                {isExport && (
                    <DialogField
                        name="password-repeat"
                        type="password"
                        autoComplete="new-password"
                        label={t('certificate.repeatPassword')}
                        error={isRepeatError && t('certificate.errors.PASSWORD_DIFFERENT')}
                        value={repeated}
                        onInput={change(setRepeated)}
                    />
                )}
                {error && !isPasswordError && !isRepeatError && <p className="tool-error" role="alert">{t(`certificate.errors.${error}`)}</p>}
                {/* Lets Enter send the form from both fields. */}
                <button type="submit" hidden />
            </form>
        </ToolDialog>
    );
}
