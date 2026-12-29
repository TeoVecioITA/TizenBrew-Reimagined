import { ArrowDownTrayIcon, ArrowTopRightOnSquareIcon, BugAntIcon, LanguageIcon, PencilSquareIcon, ShieldCheckIcon, TvIcon } from '@heroicons/react/24/solid';
import { useContext, useMemo, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { appReportUrl } from '../alerts/report.js';
import { GlobalStateContext } from '../ClientContext.jsx';
import NoteDialog from '../tools/NoteDialog.jsx';
import ToolDialog, { DialogButton } from '../tools/ToolDialog.jsx';
import { Events } from '../WebSocketClient.js';
import AppLogo from './AppLogo.jsx';
import { categoryName, formatDate, formatSize, isTooNew, similarApps } from './catalog.js';
import { useTranslated, useTranslator } from './translator.js';

// What the most common permissions mean. The others are shown by their name.
const knownPermissions = {
    internet: 'internet', 'network.public': 'internet', 'tv.inputdevice': 'remote', 'application.launch': 'launch', 'appmanager.launch': 'launch',
    'filesystem.read': 'files', 'filesystem.write': 'files', mediastorage: 'files', externalstorage: 'files', 'content.read': 'files', 'content.write': 'files',
    'tv.audio': 'sound', 'volume.set': 'sound', 'tv.window': 'window', 'tv.display': 'display', display: 'display', power: 'display',
    'application.info': 'apps', 'packagemanager.info': 'apps', 'appmanager.certificate': 'apps', 'packagemanager.install': 'install', 'package.info': 'apps',
    productinfo: 'device', 'network.get': 'device', 'systeminfo': 'device', recorder: 'microphone', microphone: 'microphone', camera: 'camera', bluetooth: 'bluetooth'
};

function Permissions({ variant, client, language }) {
    const { t } = useTranslation();
    const [result, setResult] = useState(null);

    async function load() {
        setResult('loading');
        setResult(await client.ask(Events.AppPermissions, { marketFile: variant.file }));
    }

    if (!result) {
        return (
            <DialogButton focusKey="tool-details-permissions" variant="small" onClick={load}>
                <ShieldCheckIcon aria-hidden="true" /><span>{t('details.showPermissions', { size: formatSize(variant.size, language) || '?' })}</span>
            </DialogButton>
        );
    }
    if (result === 'loading') return <p className="tool-help" role="status">{t('details.loadingPermissions')}</p>;
    if (!result.privileges) return <p className="tool-error" role="alert">{t('details.permissionsFailed')}</p>;
    const known = result.privileges.map(name => knownPermissions[name]).filter((id, index, all) => id && all.indexOf(id) === index);
    const others = result.privileges.filter(name => !knownPermissions[name]);
    if (!known.length && !others.length) return <p className="tool-help">{t('details.noPermissions')}</p>;
    return (
        <ul className="details-permissions">
            {known.map(id => <li key={id}>{t(`details.permissions.${id}`)}</li>)}
            {others.map(name => <li key={name}><code>{name}</code></li>)}
        </ul>
    );
}

/** Everything about one app, without leaving the page. */
export default function AppDetails({ app, variant, catalog, tvVersion, canInstall, onInstall, onOpen, onClose }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const [hasPreview, setHasPreview] = useState(!!app.previewImage);
    const [isWriting, setWriting] = useState(false);
    const description = useTranslated(variant.description, i18n.language);
    const translator = useTranslator(i18n.language);
    const similar = useMemo(() => similarApps(app, catalog.apps), [app, catalog]);
    const { appInfo, connection, library, savedTvs } = state.sharedData;
    const tv = savedTvs.filter(item => item.ip === connection.ip)[0] || savedTvs[0];
    const note = library.notes[variant.packageId];
    const tooNew = isTooNew(variant, tvVersion);
    const facts = [
        ['details.author', variant.owner],
        ['details.category', app.category && categoryName(t, app.category)],
        ['details.version', variant.version],
        ['details.size', formatSize(variant.size, i18n.language)],
        ['details.required', variant.requiredVersion && t('market.minimumTizen', { version: variant.requiredVersion })],
        ['details.added', formatDate(app.added, i18n.language)],
        ['details.updated', app.updated !== app.added && formatDate(app.updated, i18n.language)]
    ].filter(([, value]) => value);

    if (isWriting) return <NoteDialog app={{ name: app.name, packageId: variant.packageId }} onClose={() => setWriting(false)} />;

    return (
        <ToolDialog
            name="details"
            title={app.name}
            icon={<AppLogo app={app} />}
            initialFocus="tool-details-cancel"
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-details-cancel" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>
                    {variant.repoUrl && (
                        <a className="alert-btn alert-btn-secondary" href={variant.repoUrl} target="_blank" rel="noopener noreferrer"><span>{t('details.source')}</span><ArrowTopRightOnSquareIcon aria-hidden="true" /></a>
                    )}
                    {variant.installable && savedTvs.length > 1 && (
                        <DialogButton focusKey="tool-details-tvs" onClick={() => {
                            onClose();
                            dispatch({ type: 'SET_TOOLS', payload: { openList: { name: app.name, apps: [{ name: app.name, marketFile: variant.file, packageId: variant.packageId }], isOwn: true } } });
                        }}
                        >
                            <TvIcon aria-hidden="true" /><span>{t('details.moreTvs')}</span>
                        </DialogButton>
                    )}
                    {variant.installable && (
                        <DialogButton focusKey="tool-details-install" variant="primary" disabled={!canInstall || tooNew} onClick={() => { onClose(); onInstall(app, variant); }}>
                            <ArrowDownTrayIcon aria-hidden="true" /><span>{t('market.install')}</span>
                        </DialogButton>
                    )}
                </>
            )}
        >
            {hasPreview && <img className="details-preview" src={app.previewImage} alt={t('details.preview', { app: app.name })} referrerPolicy="no-referrer" onError={() => setHasPreview(false)} />}
            <p className="alert-text details-text" lang={description.language} dir="auto">{description.text}</p>
            {translator.state === 'needs-download' && (
                <DialogButton focusKey="tool-details-translate" variant="small" onClick={translator.download}><LanguageIcon aria-hidden="true" /><span>{t('details.translate')}</span></DialogButton>
            )}
            {translator.state === 'loading' && <p className="tool-help" role="status">{t('details.translating')}</p>}
            {tooNew && <p className="market-card-hint is-blocked">{t('market.needsTizen', { required: variant.requiredVersion, current: tvVersion })}</p>}

            <dl className="tool-facts">{facts.map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd dir="auto">{value}</dd></div>)}</dl>

            <h3 className="alert-subtitle">{t('details.permissionsTitle')}</h3>
            {variant.installable ? <Permissions key={variant.file} variant={variant} client={state.client} language={i18n.language} /> : <p className="tool-help">{t('market.notInstallable')}</p>}

            {variant.packageId && (
                <>
                    <h3 className="alert-subtitle">{t('notes.label')}</h3>
                    {note && <p className="note-text" dir="auto">{note}</p>}
                    <DialogButton focusKey="tool-details-note" variant="small" onClick={() => setWriting(true)}><PencilSquareIcon aria-hidden="true" /><span>{t(note ? 'notes.change' : 'notes.add')}</span></DialogButton>
                </>
            )}

            {similar.length > 0 && (
                <>
                    <h3 className="alert-subtitle">{t('details.similar')}</h3>
                    <ul className="details-similar">
                        {similar.map(item => (
                            <li key={item.id}><button type="button" onClick={() => onOpen(item)}><AppLogo app={item} /><span dir="auto">{item.name}</span></button></li>
                        ))}
                    </ul>
                </>
            )}

            <p className="alert-report">
                <BugAntIcon aria-hidden="true" />
                <span>{t('details.report')}{' '}<a href={appReportUrl({ app, variant, tvModel: tv && tv.model, tizen: tvVersion, version: appInfo && appInfo.version })} target="_blank" rel="noopener noreferrer">{t('alerts.report.action')}</a></span>
            </p>
        </ToolDialog>
    );
}
