import { PencilIcon, TrashIcon, TvIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { tvName } from '../discovery/SavedTvs.jsx';
import { useInstaller } from '../useInstaller.js';
import { Events } from '../WebSocketClient.js';
import ToolCard from './ToolCard.jsx';
import ToolDialog, { DialogButton, DialogField } from './ToolDialog.jsx';

export default function SavedTvsCard() {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { busy } = useInstaller();
    const [dialog, setDialog] = useState(null);
    const { client } = state;
    const { savedTvs, connection, serviceConnected } = state.sharedData;
    const isConnecting = connection.status === 'CONNECTING' || connection.status === 'RECONNECTING';
    const send = payload => client.send({ type: Events.SavedTVs, payload });

    function rename(event) {
        event.preventDefault();
        send({ action: 'rename', id: dialog.tv.id, label: dialog.label });
        setDialog(null);
    }

    return (
        <ToolCard id="tvs" icon={<TvIcon />} title={t('savedTvs.title')} text={t('savedTvs.text')}>
            {!savedTvs.length && <p className="tool-empty">{t('savedTvs.empty')}</p>}
            <ul className="tool-list">
                {savedTvs.map(tv => {
                    const name = tvName(tv, t);
                    const isCurrent = connection.status === 'CONNECTED' && connection.ip === tv.ip;
                    return (
                        <li key={tv.id}>
                            <div className="tool-list-copy">
                                <p className="tool-list-title" dir="auto">{name}</p>
                                <p className="tool-list-text">{[tv.ip, tv.model].filter(Boolean).join(' · ')}</p>
                            </div>
                            <div className="tool-list-actions">
                                {isCurrent
                                    ? <span className="tool-badge">{t('connection.CONNECTED')}</span>
                                    : (
                                        <button
                                            type="button"
                                            className="market-button"
                                            disabled={!serviceConnected || busy || isConnecting}
                                            aria-label={t('discovery.tv.connectTo', { name })}
                                            onClick={() => client.send({ type: Events.ConnectToTV, payload: tv.ip })}
                                        >
                                            {t('discovery.tv.connect')}
                                        </button>
                                    )}
                                <button type="button" className="tool-icon-button" aria-label={t('savedTvs.renameTv', { name })} title={t('savedTvs.rename')} onClick={() => setDialog({ kind: 'rename', tv, label: tv.label || tv.name })}><PencilIcon /></button>
                                <button type="button" className="tool-icon-button" aria-label={t('savedTvs.forgetTv', { name })} title={t('savedTvs.forget')} onClick={() => setDialog({ kind: 'forget', tv })}><TrashIcon /></button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {dialog && dialog.kind === 'rename' && (
                <ToolDialog
                    name="rename"
                    title={t('savedTvs.rename')}
                    icon={<TvIcon aria-hidden="true" />}
                    onClose={() => setDialog(null)}
                    footer={(
                        <>
                            <DialogButton focusKey="tool-rename-cancel" onClick={() => setDialog(null)}>{t('dashboard.cancel')}</DialogButton>
                            <DialogButton focusKey="tool-rename-ok" variant="primary" onClick={rename}>{t('savedTvs.save')}</DialogButton>
                        </>
                    )}
                >
                    <form onSubmit={rename}>
                        <DialogField
                            name="tv-name"
                            type="text"
                            autoFocus
                            autoComplete="off"
                            maxLength={40}
                            label={t('savedTvs.name')}
                            help={t('savedTvs.nameHelp')}
                            value={dialog.label}
                            onInput={event => setDialog({ ...dialog, label: event.currentTarget.value })}
                        />
                    </form>
                </ToolDialog>
            )}
            {dialog && dialog.kind === 'forget' && (
                <ToolDialog
                    name="forget"
                    title={t('savedTvs.forgetTitle', { name: tvName(dialog.tv, t) })}
                    icon={<TrashIcon aria-hidden="true" />}
                    tone="warning"
                    onClose={() => setDialog(null)}
                    footer={(
                        <>
                            <DialogButton focusKey="tool-forget-cancel" onClick={() => setDialog(null)}>{t('dashboard.cancel')}</DialogButton>
                            <DialogButton
                                focusKey="tool-forget-ok"
                                variant="primary"
                                onClick={() => {
                                    send({ action: 'forget', id: dialog.tv.id });
                                    setDialog(null);
                                }}
                            >
                                {t('savedTvs.forget')}
                            </DialogButton>
                        </>
                    )}
                >
                    <p className="alert-text">{t('savedTvs.forgetText')}</p>
                </ToolDialog>
            )}
        </ToolCard>
    );
}
