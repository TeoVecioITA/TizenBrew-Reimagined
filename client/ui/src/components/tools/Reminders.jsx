import { ArrowDownTrayIcon, ArrowPathRoundedSquareIcon, BookOpenIcon, ComputerDesktopIcon, KeyIcon, LifebuoyIcon, SparklesIcon } from '@heroicons/react/24/solid';
import { useContext, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { isPhone, isTV } from '../alerts/problems.js';
import { GlobalStateContext } from '../ClientContext.jsx';
import CopyValue from '../guide/CopyValue.jsx';
import { FocusButton } from '../Item.jsx';
import { formatDate } from '../market/catalog.js';
import { Events } from '../WebSocketClient.js';
import { BackupDialog } from './CertificateCard.jsx';
import '../../styles/guide.css';
import '../../styles/tools.css';

const DAY = 24 * 60 * 60 * 1000;
const EXPIRY_DAYS = 30;
const LATER_DAYS = 7;
const LATER_KEY = 'tizenbrew-reminder-later';

function readLater() {
    try { return JSON.parse(localStorage.getItem(LATER_KEY)) || {}; } catch (_) { return {}; }
}

export const fileOfUpdate = update => update.marketFile || update.repo;

/** What needs the user's attention on the home page. Everything can wait, except where a TV stopped working. */
export default function Reminders() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const loc = useLocation();
    const [later, setLater] = useState(readLater);
    const [isSaving, setSaving] = useState(false);
    const { client } = state;
    const { addressChange, certificate, connectedToTV, myApps, queue, serviceConnected } = state.sharedData;
    if (isTV || !client || !serviceConnected) return null;

    function postpone(id) {
        const next = { ...later, [id]: Date.now() };
        try { localStorage.setItem(LATER_KEY, JSON.stringify(next)); } catch (_) { }
        setLater(next);
    }

    const isDue = id => !later[id] || Date.now() - later[id] > LATER_DAYS * DAY;
    const hasCertificate = !isPhone && !!certificate && certificate.isPresent;
    const daysLeft = hasCertificate && certificate.validUntil ? Math.floor((Date.parse(certificate.validUntil) - Date.now()) / DAY) : null;
    const isOpen = file => queue.items.some(item => item.file === file && (item.state === 'waiting' || item.state === 'running'));
    const updates = connectedToTV && myApps ? myApps.apps.filter(app => app.update && !isOpen(fileOfUpdate(app.update))) : [];
    const missing = connectedToTV && myApps && myApps.missing || [];
    const names = apps => apps.map(app => app.name).join(', ');

    const cards = [];
    if (addressChange && !connectedToTV) cards.push({
        id: 'address', tone: 'warning', Icon: ComputerDesktopIcon, values: { name: addressChange.name || 'TV', from: addressChange.from, to: addressChange.to },
        extra: <CopyValue value={addressChange.to} />,
        actions: [{ id: 'guide', Icon: BookOpenIcon, label: t('alerts.actions.openGuide'), run: () => loc.route('/ui/dist/index.html/guide') }]
    });
    if (missing.length) cards.push({
        id: 'missing', tone: 'warning', Icon: LifebuoyIcon, values: { count: missing.length, apps: names(missing) },
        actions: [
            { id: 'restore', isMain: true, Icon: ArrowDownTrayIcon, label: t('reminders.missing.restore'), run: () => dispatch({ type: 'SET_TOOLS', payload: { openList: { name: t('reminders.missing.list'), apps: missing } } }) },
            { id: 'forget', label: t('reminders.missing.forget'), run: () => {
                client.send({ type: Events.AppLibrary, payload: { action: 'forget-missing', packageIds: missing.map(app => app.packageId) } });
                dispatch({ type: 'SET_TOOLS', payload: { myApps: { ...myApps, missing: [] } } });
            } }
        ]
    });
    if (daysLeft !== null && daysLeft <= EXPIRY_DAYS && (daysLeft < 0 || isDue('expiry'))) cards.push({
        id: daysLeft < 0 ? 'expired' : 'expiry', tone: 'warning', Icon: KeyIcon, values: { date: formatDate(certificate.validUntil, i18n.language) }, canWait: daysLeft >= 0,
        actions: [{ id: 'renew', isMain: true, Icon: ArrowPathRoundedSquareIcon, label: t('reminders.renew'), isDisabled: !connectedToTV, run: () => dispatch({ type: 'SET_QR_CODE', payload: true }) }]
    });
    if (hasCertificate && !certificate.backedUpAt && isDue('backup')) cards.push({
        id: 'backup', tone: 'info', Icon: KeyIcon, canWait: true,
        actions: [{ id: 'save', isMain: true, Icon: ArrowDownTrayIcon, label: t('certificate.export'), run: () => setSaving(true) }]
    });
    if (updates.length) cards.push({
        id: 'updates', tone: 'info', Icon: SparklesIcon, values: { count: updates.length, apps: names(updates) },
        actions: [
            { id: 'install', isMain: true, Icon: ArrowDownTrayIcon, label: t('myApps.updateAll', { count: updates.length }), run: () => client.queueInstall(updates.map(app => ({ file: fileOfUpdate(app.update), label: app.name }))) },
            { id: 'open', label: t('myApps.title'), run: () => loc.route('/ui/dist/index.html/my-apps') }
        ]
    });
    if (!cards.length && !isSaving) return null;

    return (
        <section className="reminders" aria-label={t('reminders.title')}>
            {cards.map(({ id, tone, Icon, values, extra, actions, canWait }) => (
                <article key={id} className={`reminder is-${tone}`}>
                    <span className="tool-icon" aria-hidden="true"><Icon /></span>
                    <div className="reminder-copy">
                        <h2>{t(`reminders.${id}.title`, values)}</h2>
                        <p>{t(`reminders.${id}.text`, values)}</p>
                        {extra}
                        <div className="tool-actions">
                            {actions.map(action => (
                                <FocusButton key={action.id} className={`market-button ${action.isMain ? 'market-button-install' : ''}`} focusKey={`reminder-${id}-${action.id}`} disabled={action.isDisabled} onClick={action.run}>
                                    {action.Icon && <action.Icon />}<span>{action.label}</span>
                                </FocusButton>
                            ))}
                            {canWait && <FocusButton className="market-button" focusKey={`reminder-${id}-later`} onClick={() => postpone(id)}>{t('update.later')}</FocusButton>}
                        </div>
                    </div>
                </article>
            ))}
            {isSaving && <BackupDialog onClose={() => setSaving(false)} />}
        </section>
    );
}
