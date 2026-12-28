import { ArrowDownTrayIcon, GlobeAltIcon, ShieldExclamationIcon } from '@heroicons/react/24/solid';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Modal, { DialogButton } from '../alerts/Modal.jsx';

// The page sits below the header in the stacking order, so its dialogs have to be drawn outside of it.
function PageModal(props) {
    return createPortal(<Modal {...props} />, document.body);
}

export function RootDialog({ label, onConfirm, onClose }) {
    const { t } = useTranslation();

    return (
        <PageModal
            name="market-root"
            title={t('market.root.title')}
            icon={<ShieldExclamationIcon aria-hidden="true" />}
            tone="warning"
            initialFocus="market-root-cancel"
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="market-root-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="market-root-install" variant="primary" onClick={onConfirm}>
                        <ArrowDownTrayIcon aria-hidden="true" />
                        <span>{t('market.root.confirm')}</span>
                    </DialogButton>
                </>
            )}
        >
            <p className="alert-text">{t('market.root.text', { app: label })}</p>
        </PageModal>
    );
}

// The TV has no browser tab to open, so it shows the address instead.
export function DetailsDialog({ app, variant, onClose }) {
    const { t } = useTranslation();

    return (
        <PageModal
            name="market-details"
            title={app.name}
            icon={<GlobeAltIcon aria-hidden="true" />}
            initialFocus="market-details-close"
            onClose={onClose}
            footer={<DialogButton focusKey="market-details-close" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>}
        >
            <p className="alert-text">{t('market.openElsewhere')}</p>
            <p className="market-address">{variant.repoUrl.replace(/^https:\/\//, '')}</p>
        </PageModal>
    );
}
