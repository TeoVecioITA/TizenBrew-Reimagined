import { ArrowUturnLeftIcon, ClockIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { formatDate, formatSize } from '../market/catalog.js';
import { useInstaller } from '../useInstaller.js';
import { Events } from '../WebSocketClient.js';
import ToolDialog, { DialogButton } from './ToolDialog.jsx';

/** Earlier versions of an app: the ones kept on this computer, and those that its project still offers. */
export default function VersionsDialog({ app, onClose }) {
    const { state } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const { busy, start } = useInstaller();
    const [result, setResult] = useState(null);

    useEffect(() => {
        let isOpen = true;
        state.client.ask(Events.AppVersions, { packageId: app.packageId }).then(answer => { if (isOpen) setResult(answer); });
        return () => { isOpen = false; };
    }, []);

    function install(choice) {
        onClose();
        start('version', { type: Events.AppVersions, payload: { action: 'install', packageId: app.packageId, ...choice } });
    }

    const date = value => formatDate(value, i18n.language);
    const groups = !result || result.error ? [] : [
        { id: 'kept', items: result.kept.map(item => ({ key: item.sha256, choice: { sha256: item.sha256 }, name: item.version || t('versions.unknown'), text: [t('versions.savedOn', { date: date(item.savedAt) }), formatSize(item.size, i18n.language)].join(' · '), isCurrent: item.isCurrent })) },
        { id: 'releases', items: result.releases.map(item => ({ key: item.tag, choice: { tag: item.tag }, name: item.tag, text: [date(item.date), item.isBeta && t('versions.beta')].filter(Boolean).join(' · '), isCurrent: item.isCurrent })) }
    ].filter(group => group.items.length);
    const canGoBack = groups.some(group => group.items.some(item => !item.isCurrent));

    return (
        <ToolDialog
            name="versions"
            title={t('versions.title', { app: app.name })}
            icon={<ClockIcon aria-hidden="true" />}
            onClose={onClose}
            footer={<DialogButton focusKey="tool-versions-cancel" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>}
        >
            {!result && <p className="tool-help" role="status">{t('versions.loading')}</p>}
            {result && <p className="alert-text">{t(result.error ? 'versions.failed' : canGoBack ? 'versions.text' : 'versions.none')}</p>}
            {groups.map(group => (
                <section key={group.id} className="app-choice-group">
                    <h3>{t(`versions.${group.id}`)}</h3>
                    <ul className="tool-list">
                        {group.items.map(item => (
                            <li key={item.key}>
                                <div className="tool-list-copy"><p className="tool-list-title" dir="auto">{item.name}</p><p className="tool-list-text">{item.text}</p></div>
                                <div className="tool-list-actions">
                                    {item.isCurrent ? <span className="tool-badge">{t('versions.current')}</span> : (
                                        <DialogButton focusKey={`tool-version-${item.key}`} variant="small" disabled={busy} aria-label={t('versions.installVersion', { version: item.name })} onClick={() => install(item.choice)}>
                                            <ArrowUturnLeftIcon aria-hidden="true" /><span>{t('market.install')}</span>
                                        </DialogButton>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
            {result && result.failed && <p className="tool-help">{t('versions.offline')}</p>}
        </ToolDialog>
    );
}
