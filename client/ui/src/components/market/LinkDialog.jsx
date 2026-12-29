import { LinkIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import ToolDialog, { DialogButton, DialogField } from '../tools/ToolDialog.jsx';
import { readBundleLink } from './bundleLink.js';

/** Opens a bundle from the link that somebody sent. */
export default function LinkDialog({ onClose }) {
    const { dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const [error, setError] = useState(null);

    function open(event) {
        event.preventDefault();
        const result = readBundleLink(text);
        if (result.error) {
            setError(result.error);
            return;
        }
        onClose();
        dispatch({ type: 'SET_TOOLS', payload: { openList: result } });
    }

    return (
        <ToolDialog
            name="link"
            title={t('lists.link.open')}
            icon={<LinkIcon aria-hidden="true" />}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-link-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="tool-link-ok" variant="primary" disabled={!text.trim()} onClick={open}>{t('lists.link.show')}</DialogButton>
                </>
            )}
        >
            <form onSubmit={open}>
                <DialogField
                    name="bundle-link"
                    autoFocus
                    autoComplete="off"
                    spellCheck="false"
                    label={t('lists.link.label')}
                    help={t('lists.link.help')}
                    error={error && t(error === 'FILE_TOO_NEW' ? 'lists.errors.FILE_TOO_NEW' : 'lists.link.invalid')}
                    value={text}
                    onInput={event => { setText(event.currentTarget.value); setError(null); }}
                />
            </form>
        </ToolDialog>
    );
}
