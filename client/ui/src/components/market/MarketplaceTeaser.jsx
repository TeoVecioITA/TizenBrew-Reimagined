import { ArrowRightIcon } from '@heroicons/react/16/solid';
import { BuildingStorefrontIcon } from '@heroicons/react/24/outline';
import { useMemo } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../Item.jsx';
import AppLogo from './AppLogo.jsx';
import { sortApps } from './catalog.js';
import { marketPath, useMarketData } from './useMarket.js';
import '../../styles/market.css';

const LOGO_COUNT = 5;

export default function MarketplaceTeaser() {
    const { t } = useTranslation();
    const loc = useLocation();
    const { catalog } = useMarketData();
    const logos = useMemo(() => (catalog ? sortApps(catalog.apps.filter(app => app.icon), 'new').slice(0, LOGO_COUNT) : []), [catalog]);

    return (
        <FocusButton className="market-teaser" focusKey="market-teaser" onClick={() => loc.route(marketPath)}>
            <span className="dash-card-icon"><BuildingStorefrontIcon /></span>
            <span className="market-teaser-copy">
                <span className="market-teaser-title">{t('market.title')}</span>
                <span className="market-teaser-text">
                    {catalog ? t('market.teaser.textCount', { count: catalog.apps.length }) : t('market.teaser.text')}
                </span>
            </span>
            {logos.length > 0 && <span className="market-teaser-logos">{logos.map(app => <AppLogo key={app.id} app={app} />)}</span>}
            <span className="market-teaser-action">{t('market.teaser.action')}<ArrowRightIcon className="dash-card-arrow" /></span>
        </FocusButton>
    );
}
