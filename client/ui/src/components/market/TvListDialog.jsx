import { TvIcon } from '@heroicons/react/24/solid';
import { useContext } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import ToolDialog, { DialogButton } from '../tools/ToolDialog.jsx';

/** The apps that were installed from this computer, by TV: to copy them to another one, or to put them back. */
export default function TvListDialog({ onClose }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { library, connection, savedTvs } = state.sharedData;
    const current = savedTvs.filter(tv => connection.status === 'CONNECTED' && tv.ip === connection.ip)[0];
    const tvs = library.tvs.filter(tv => tv.apps.length);

    function open(tv) {
        onClose();
        dispatch({ type: 'SET_TOOLS', payload: { openList: { name: t('lists.backupName', { tv: tv.name }), apps: tv.apps, isOwn: true } } });
    }

    return (
        <ToolDialog
            name="tv-list"
            title={t('lists.fromTv.title')}
            icon={<TvIcon aria-hidden="true" />}
            onClose={onClose}
            footer={<DialogButton focusKey="tool-tv-list-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>}
        >
            <p className="alert-text">{t(tvs.length ? 'lists.fromTv.text' : 'lists.fromTv.empty')}</p>
            <ul className="tool-list">
                {tvs.map(tv => (
                    <li key={tv.id}>
                        <div className="tool-list-copy">
                            <p className="tool-list-title" dir="auto">{tv.name}</p>
                            <p className="tool-list-text">{[t('lists.fromTv.count', { count: tv.apps.length }), current && current.id === tv.id && t('lists.fromTv.current')].filter(Boolean).join(' · ')}</p>
                        </div>
                        <div className="tool-list-actions"><DialogButton focusKey={`tool-tv-list-${tv.id}`} variant="small" onClick={() => open(tv)}>{t('lists.link.show')}</DialogButton></div>
                    </li>
                ))}
            </ul>
            {library.listFolder && <p className="tool-help">{t('lists.fromTv.folder', { folder: library.listFolder })}</p>}
        </ToolDialog>
    );
}
