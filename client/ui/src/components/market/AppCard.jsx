import { ArrowDownTrayIcon, ArrowPathIcon, ArrowTopRightOnSquareIcon, CheckCircleIcon, ClockIcon, ExclamationTriangleIcon, QueueListIcon, StarIcon } from '@heroicons/react/20/solid';
import { StarIcon as EmptyStarIcon } from '@heroicons/react/24/outline';
import { memo } from 'react';
import { useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../Item.jsx';
import { isTv } from '../useInstaller.js';
import AppLogo from './AppLogo.jsx';
import VariantPicker from './VariantPicker.jsx';
import { categoryName, formatSize, isRecent, isTooNew } from './catalog.js';
import CategoryIcon from './CategoryIcon.jsx';

const knownFlags = ['root', 'closed-source', 'self-updating', 'paid', 'freemium'];

// Outside the component because cards come and go with every search.
const choices = {};

// `installing` is the variant that is being installed, which can also come from another tab.
function AppCard({ app, tvVersion, locked, installing, operation, canQueue, queuedFiles, isFavorite, onFavorite, onInstall, onDetails }) {
    const { t, i18n } = useTranslation();
    const [, setChoice] = useState(null);
    const [pickerOpen, setPickerOpen] = useState(false);
    // The service sorts the packages for the connected TV. On the TV itself only this page may know the version.
    const variant = installing
        || app.variants.filter(item => item.file === choices[app.id])[0]
        || app.variants.filter(item => item.installable && !isTooNew(item, tvVersion))[0]
        || app.variants[0];
    const hasVariants = app.variants.length > 1;
    const id = app.domId;
    // While something is being installed, the next app joins the queue. The text keeps `memo` working.
    const isQueued = !installing && queuedFiles.split('|').indexOf(variant.file) !== -1;
    const joinsQueue = canQueue && !installing && !isQueued;

    let reason = null;
    if (!variant.installable) reason = t(variant.blockedReason === 'needs-settings' ? 'market.needsSettings' : 'market.notInstallable');
    else if (isTooNew(variant, tvVersion)) reason = t('market.needsTizen', { required: variant.requiredVersion, current: tvVersion });

    function describe(item) {
        return [
            item.version && t('market.version', { version: item.version }),
            formatSize(item.size, i18n.language),
            item.requiredVersion && t('market.minimumTizen', { version: item.requiredVersion })
        ].filter(Boolean).join(' · ');
    }

    const detailsLabel = t('market.detailsOf', { app: app.name });
    const details = (
        <>
            <span>{t('market.details')}</span>
            {!isTv && <ArrowTopRightOnSquareIcon />}
        </>
    );

    return (
        <li className={`market-card ${installing ? 'is-installing' : ''} ${pickerOpen ? 'is-open' : ''}`}>
            <div className="market-card-head">
                <AppLogo app={app} />
                <div className="market-card-names">
                    <h3 className="market-card-title" dir="auto">{app.name}</h3>
                    {variant.owner && <p className="market-card-author">{t('market.by', { author: variant.owner })}</p>}
                </div>
                <FocusButton
                    className={`market-star ${isFavorite ? 'is-marked' : ''}`}
                    focusKey={`${id}-favorite`}
                    aria-pressed={isFavorite ? 'true' : 'false'}
                    aria-label={t('market.favorite', { app: app.name })}
                    title={t('market.favorite', { app: app.name })}
                    onClick={() => onFavorite(app.id)}
                >
                    {isFavorite ? <StarIcon /> : <EmptyStarIcon />}
                </FocusButton>
            </div>

            {(tvVersion || isRecent(app)) && (
                <p className="market-badges">
                    {isRecent(app) && <span className="market-badge is-new">{t('market.new')}</span>}
                    {tvVersion && variant.installable && (
                        <span className={`market-badge ${reason ? 'is-blocked' : 'is-compatible'}`}>
                            {reason ? <ExclamationTriangleIcon aria-hidden="true" /> : <CheckCircleIcon aria-hidden="true" />}
                            {t(reason ? 'market.incompatible' : 'market.compatible')}
                        </span>
                    )}
                </p>
            )}

            {app.category && (
                <p className="market-card-category">
                    <CategoryIcon id={app.category.id} color={app.category.color} />
                    {categoryName(t, app.category)}
                </p>
            )}
            <p className="market-card-text" lang="en" dir="auto">{variant.description}</p>

            {variant.flags.length > 0 && (
                <ul className="market-flags" aria-label={t('market.flagsLabel')}>
                    {variant.flags.map(flag => {
                        const isKnown = knownFlags.indexOf(flag) !== -1;
                        return <li key={flag} className={`market-flag ${flag === 'root' ? 'is-root' : ''}`} lang={isKnown ? undefined : 'en'}>{isKnown ? t(`market.flags.${flag}`) : flag}</li>;
                    })}
                </ul>
            )}

            {installing
                ? <p className="market-card-meta is-running">{t(operation || 'dashboard.starting')}</p>
                : <p className="market-card-meta">{describe(variant)}</p>}

            {hasVariants && (
                <VariantPicker
                    id={id}
                    variants={app.variants}
                    selected={variant}
                    disabled={locked}
                    hint={tvVersion && !reason && t('market.yourTizen', { version: tvVersion })}
                    describe={describe}
                    onOpenChange={setPickerOpen}
                    onChange={(item) => {
                        choices[app.id] = item.file;
                        setChoice(item.file);
                    }}
                />
            )}
            {reason && <p id={`${id}-reason`} className="market-card-hint is-blocked">{reason}</p>}

            <div className="market-card-actions">
                {variant.installable && (
                    <FocusButton
                        className={`market-button market-button-install ${installing ? 'is-busy' : ''}`}
                        focusKey={`${id}-install`}
                        disabled={(locked && !joinsQueue) || !!reason}
                        aria-label={installing || isQueued ? undefined : t(joinsQueue ? 'queue.addApp' : 'market.installApp', { app: app.name })}
                        aria-describedby={reason ? `${id}-reason` : undefined}
                        onClick={() => onInstall(app, variant)}
                    >
                        {installing ? <ArrowPathIcon className="dash-spinner" /> : isQueued ? <ClockIcon /> : joinsQueue ? <QueueListIcon /> : <ArrowDownTrayIcon />}
                        <span>{t(installing ? 'market.installing' : isQueued ? 'queue.waiting' : joinsQueue ? 'queue.add' : 'market.install')}</span>
                    </FocusButton>
                )}
                {variant.repoUrl && (isTv ? (
                    <FocusButton className="market-button" focusKey={`${id}-details`} aria-label={detailsLabel} onClick={() => onDetails(app, variant)}>{details}</FocusButton>
                ) : (
                    <a className="market-button" href={variant.repoUrl} target="_blank" rel="noopener noreferrer" aria-label={detailsLabel}>{details}</a>
                ))}
            </div>
        </li>
    );
}

export default memo(AppCard);
