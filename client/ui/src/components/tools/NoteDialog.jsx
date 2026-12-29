import { PencilSquareIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { Events } from '../WebSocketClient.js';
import ToolDialog, { DialogButton } from './ToolDialog.jsx';

/** A note of the user about an app. It stays on this computer. */
export default function NoteDialog({ app, onClose }) {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [text, setText] = useState(state.sharedData.library.notes[app.packageId] || '');
    const field = useRef(null);

    // Later than the dialog, which first moves the focus to one of its buttons.
    useEffect(() => {
        const timer = setTimeout(() => field.current.focus(), 60);
        return () => clearTimeout(timer);
    }, []);

    function save() {
        if (state.client.send({ type: Events.AppLibrary, payload: { action: 'note', packageId: app.packageId, text } })) onClose();
    }

    return (
        <ToolDialog
            name="note"
            title={t('notes.title', { app: app.name })}
            icon={<PencilSquareIcon aria-hidden="true" />}
            closeOnBackdrop={false}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-note-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="tool-note-ok" variant="primary" onClick={save}>{t('savedTvs.save')}</DialogButton>
                </>
            )}
        >
            <div className="tool-field">
                <label htmlFor="tool-note-text">{t('notes.label')}</label>
                <textarea ref={field} id="tool-note-text" className="dash-input note-field" rows="4" maxLength="500" value={text} onInput={event => setText(event.currentTarget.value)} />
                <p className="tool-help">{t('notes.help')}</p>
            </div>
        </ToolDialog>
    );
}
