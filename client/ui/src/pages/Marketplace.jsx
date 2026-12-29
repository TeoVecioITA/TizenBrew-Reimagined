import { ArrowPathIcon, ArrowPathRoundedSquareIcon, CheckCircleIcon, CurrencyDollarIcon, LockClosedIcon, CursorArrowRaysIcon, HandRaisedIcon, MagnifyingGlassIcon, SparklesIcon, StarIcon, UserGroupIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import { FocusButton } from '../components/Item.jsx';
import { homePath, isTv, keepNativeKeys, marketCard, useInstaller } from '../components/useInstaller.js';
import { Events, connectFirstNotice } from '../components/WebSocketClient.js';
import BundleCard from '../components/market/BundleCard.jsx';
import AppDetails from '../components/market/AppDetails.jsx';
import AppCard from '../components/market/AppCard.jsx';
import { DetailsDialog, RootDialog } from '../components/market/MarketDialogs.jsx';
import CategoryIcon from '../components/market/CategoryIcon.jsx';
import MyBundlesCard from '../components/market/MyBundlesCard.jsx';
import { toggleFavorite, useFavorites } from '../components/market/favorites.js';
import { categoryName, formatDate, isCompatible, isRecent, isTooNew, isUpdated, isWithout, searchApps, sortApps } from '../components/market/catalog.js';
import { useMarket } from '../components/market/useMarket.js';
import '../styles/dashboard.css';
import '../styles/market.css';

const FIRST_PAGE = 24;
const NEXT_PAGE = 48;
const ALL = 'all';
// Not categories of the catalog, whose names have no colon.
const FAVORITES = 'own:favorites';
const RECENT = 'own:recent';
const UPDATED = 'own:updated';
const ownIcons = { [FAVORITES]: StarIcon, [RECENT]: SparklesIcon, [UPDATED]: ArrowPathRoundedSquareIcon };
// What the user can hide, with the flags of the catalog that say so.
const hidden = [
    { id: 'paid', flags: ['paid', 'freemium'], Icon: CurrencyDollarIcon },
    { id: 'closed', flags: ['closed-source'], Icon: LockClosedIcon }
];
const sourceUrl = 'https://github.com/Apps2Samsung/tizen-community-packages';
const otherSourcesUrl = 'https://github.com/TeoVecioITA/TizenBrew-Reimagined/tree/main/marketplace';
const licenseUrl = 'https://creativecommons.org/licenses/by-sa/4.0/';

const notices = [
    { key: 'community', Icon: UserGroupIcon },
    { key: 'risk', Icon: HandRaisedIcon },
    { key: 'purpose', Icon: CursorArrowRaysIcon }
];

// Leaving the page to connect the TV must not lose the search.
const view = { query: '', category: ALL, order: 'new', onlyCompatible: false, hides: {}, shown: FIRST_PAGE, scroll: 0 };

function fullName(app, variant) {
    return app.variants.length > 1 ? `${app.name} (${variant.label})` : app.name;
}

export default function Marketplace() {
    const { t } = useTranslation();
    const page = useRef(null);
    const market = useMarket();
    const { catalog, status, error, serviceConnected } = market;
    const isLoading = status === 'loading';

    useEffect(() => {
        const node = page.current;
        return () => { view.scroll = node.scrollTop; };
    }, []);

    // Before the first paint, or the list would jump.
    useLayoutEffect(() => {
        if (catalog) page.current.scrollTop = view.scroll;
    }, [!!catalog]);

    useEffect(() => {
        if (!isTv) return;
        if (catalog) {
            setFocus(`market-category-${view.category}`);
            // Moving the focus scrolls the page, but the notice at the top has to be seen first.
            const timer = setTimeout(() => { page.current.scrollTop = 0; }, 100);
            return () => clearTimeout(timer);
        }
        if (status === 'error') setFocus('market-retry');
    }, [!!catalog, status === 'error']);

    return (
        <main ref={page} className={`dash-page market-page ${isTv ? 'is-tv' : ''}`} onKeyDown={keepNativeKeys}>
            <div className="dash-shell market-shell">
                <header className="dash-heading market-heading">
                    <h1>{t('market.title')}</h1>
                    <p className="dash-hint">{t('market.intro')}</p>
                </header>

                <section className="market-notice" aria-labelledby="market-notice-title">
                    <h2 id="market-notice-title">{t('market.notice.title')}</h2>
                    <ul>
                        {notices.map(({ key, Icon }) => (
                            <li key={key}><Icon aria-hidden="true" /><span>{t(`market.notice.${key}`)}</span></li>
                        ))}
                    </ul>
                </section>

                <BundleCard />
                {!isTv && <MyBundlesCard />}

                {catalog && <CatalogState market={market} />}
                {catalog && <Catalog catalog={catalog} tvVersion={market.tvVersion} isLastTv={market.isLastTv} />}
                {!catalog && status === 'error' && <LoadError error={error} serviceConnected={serviceConnected} onRetry={market.retry} />}
                {!catalog && status !== 'error' && (serviceConnected || isLoading ? <Skeleton /> : <LoadError error={{ code: 'SERVICE_OFFLINE' }} />)}

                <Credit generatedAt={market.generatedAt} />
            </div>
        </main>
    );
}

function ExternalLink({ href, children }) {
    return isTv ? <span>{children}</span> : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function Credit({ generatedAt }) {
    const { t, i18n } = useTranslation();
    const date = formatDate(generatedAt, i18n.language);

    return (
        <footer className="market-credit">
            <p lang="en">
                App catalog by <ExternalLink href={sourceUrl}>Apps2Samsung community packages</ExternalLink>, <ExternalLink href={licenseUrl}>CC BY-SA 4.0</ExternalLink>, and <ExternalLink href={otherSourcesUrl}>other sources</ExternalLink>
            </p>
            {date && <p>{t('market.updated', { date })}</p>}
        </footer>
    );
}

function CatalogState({ market }) {
    const { t, i18n } = useTranslation();
    const { stale, status, error, serviceConnected } = market;
    const isLoading = status === 'loading';
    // While checking again the message stays, or the page would jump twice.
    const wasShown = useRef(false);
    const show = stale || !!error || (isLoading && wasShown.current);
    wasShown.current = show;
    if (!show) return null;

    return (
        <div className="market-stale" role="status">
            <p>{t('market.stale', { date: formatDate(market.generatedAt, i18n.language) })}</p>
            <FocusButton className="market-button" focusKey="market-refresh" disabled={isLoading || !serviceConnected} onClick={market.retry}>
                <ArrowPathIcon className={isLoading ? 'dash-spinner' : ''} />
                <span>{t(isLoading ? 'market.refreshing' : 'market.refresh')}</span>
            </FocusButton>
        </div>
    );
}

function LoadError({ error, serviceConnected, onRetry }) {
    const { t } = useTranslation();
    const code = error && ['MARKET_INVALID', 'SERVICE_OFFLINE'].indexOf(error.code) !== -1 ? error.code : 'MARKET_UNAVAILABLE';
    const canRetry = code !== 'SERVICE_OFFLINE';

    return (
        <div className="market-message" role="alert">
            <h2>{t(`market.errors.${code}.title`)}</h2>
            <p>{t(`market.errors.${code}.text`)}</p>
            {canRetry && (
                <FocusButton className="market-button market-button-install" focusKey="market-retry" disabled={!serviceConnected} onClick={onRetry}>
                    <ArrowPathIcon />
                    <span>{t('market.retry')}</span>
                </FocusButton>
            )}
        </div>
    );
}

function Skeleton() {
    const { t } = useTranslation();

    return (
        <>
            <p className="market-count" role="status">{t('market.loading')}</p>
            <div className="market-grid" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5, 6, 7].map(index => (
                    <div key={index} className="market-card market-skeleton">
                        <div className="market-card-head"><span className="market-logo" /><span className="market-bone is-title" /></div>
                        <span className="market-bone" />
                        <span className="market-bone" />
                        <span className="market-bone is-short" />
                        <span className="market-bone is-button" />
                    </div>
                ))}
            </div>
        </>
    );
}

function SearchField({ value, onChange, onDone }) {
    const { t } = useTranslation();
    const { ref, focused } = useFocusable({ focusable: isTv, focusKey: 'market-search' });

    // On the TV the text field needs the real focus as well, or the on-screen keyboard does not open.
    useEffect(() => {
        if (!isTv) return;
        if (focused) ref.current.focus();
        else ref.current.blur();
    }, [focused]);

    function onKeyDown(event) {
        if (event.keyCode === 27 && value) {
            event.preventDefault();
            onChange('');
        } else if (isTv && event.keyCode === 65376) {
            event.preventDefault();
            onDone();
        } else if (isTv && event.keyCode === 13) {
            // Leave Enter to the TV, which opens the on-screen keyboard with it.
            event.stopPropagation();
        }
    }

    return (
        <div className="market-search" role="search">
            <MagnifyingGlassIcon className="market-search-icon" aria-hidden="true" />
            <input
                ref={ref}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck="false"
                className={`dash-input ${isTv && focused ? 'focus' : ''}`}
                value={value}
                placeholder={t('market.searchPlaceholder')}
                aria-label={t('market.search')}
                onInput={event => onChange(event.currentTarget.value)}
                onKeyDown={onKeyDown}
            />
            {value && !isTv && (
                <button
                    type="button"
                    className="market-search-clear"
                    aria-label={t('market.clearSearch')}
                    onClick={() => {
                        onChange('');
                        ref.current.focus();
                    }}
                >
                    <XMarkIcon />
                </button>
            )}
        </div>
    );
}

function ChipIcon({ chip }) {
    const Icon = ownIcons[chip.id];
    return Icon ? <Icon className="market-own-icon" aria-hidden="true" /> : <CategoryIcon id={chip.id} color={chip.color} />;
}

function Catalog({ catalog, tvVersion, isLastTv }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const { busy, activeCard, operation, start } = useInstaller();
    const [text, setText] = useState(view.query);
    const [query, setQuery] = useState(view.query);
    const [chosenCategory, setCategory] = useState(view.category);
    const [order, setOrder] = useState(view.order);
    const [onlyCompatible, setOnlyCompatible] = useState(view.onlyCompatible);
    const [hides, setHides] = useState(view.hides);
    const favorites = useFavorites();
    const [shown, setShown] = useState(view.shown);
    const [dialog, setDialog] = useState(null);
    const list = useRef(null);
    const firstNew = useRef(null);
    // A new copy of the catalog may no longer have the chosen category.
    const category = ownIcons[chosenCategory] || catalog.categories.some(item => item.id === chosenCategory) ? chosenCategory : ALL;
    const filtersTv = onlyCompatible && !!tvVersion;

    const sorted = useMemo(() => sortApps(catalog.apps, order), [catalog, order]);
    const found = useMemo(
        () => {
            const unwanted = hidden.filter(item => hides[item.id]).reduce((flags, item) => flags.concat(item.flags), []);
            return searchApps(sorted, query).filter(app => (!filtersTv || isCompatible(app, tvVersion)) && isWithout(app, unwanted));
        },
        [sorted, query, filtersTv, tvVersion, hides]
    );
    const inCategory = id => found.filter(app => (id === FAVORITES ? favorites.indexOf(app.id) !== -1
        : id === RECENT ? isRecent(app) : id === UPDATED ? isUpdated(app) : app.category && app.category.id === id));
    const results = category === ALL ? found : inCategory(category);
    const visible = results.slice(0, shown);

    const queuedFiles = state.sharedData.queue.items.filter(item => item.state === 'waiting').map(item => item.file);

    view.query = query;
    view.category = category;
    view.order = order;
    view.onlyCompatible = onlyCompatible;
    view.hides = hides;
    view.shown = shown;

    useEffect(() => {
        if (text === query) return;
        const timer = setTimeout(() => {
            setQuery(text);
            setShown(FIRST_PAGE);
        }, 200);
        return () => clearTimeout(timer);
    }, [text]);

    // The "show more" button moves down with every page: carry on from the first new card instead.
    useEffect(() => {
        if (firstNew.current === null) return;
        const app = results[firstNew.current];
        const card = list.current.children[firstNew.current];
        firstNew.current = null;
        if (isTv) setFocus(`${app.domId}-${card.querySelector('.market-button-install') ? 'install' : 'details'}`);
        else {
            const control = card.querySelector('button, a');
            if (control) control.focus();
        }
    }, [shown]);

    const latest = useRef({});
    latest.current = { install };
    const onInstall = useCallback((app, variant) => latest.current.install(app, variant), []);
    const onDetails = useCallback((app, variant) => setDialog({ kind: 'details', app, variant }), []);

    function install(app, variant, confirmed) {
        // The installer on the TV only connects while it installs.
        if (!isTv && !state.sharedData.connectedToTV) {
            dispatch({ type: 'ADD_NOTIFICATION', payload: { id: connectFirstNotice, type: 'warning', key: 'market.connectFirst', args: { app: app.name } } });
            loc.route(homePath);
            return;
        }
        if (variant.flags.indexOf('root') !== -1 && !confirmed) {
            setDialog({ kind: 'root', app, variant });
            return;
        }
        if (busy && !isTv) {
            state.client.queueInstall([{ file: variant.file, label: fullName(app, variant) }]);
            return;
        }
        start(marketCard(variant.file), { type: Events.InstallPackage, payload: { marketFile: variant.file } });
    }

    function changeCategory(id) {
        setCategory(id);
        setShown(FIRST_PAGE);
    }

    function reset() {
        setText('');
        setQuery('');
        setOnlyCompatible(false);
        setHides({});
        changeCategory(ALL);
        if (isTv) setFocus(`market-category-${ALL}`);
        else document.querySelector('.market-search input').focus();
    }

    const chips = [
        { id: ALL, name: t('market.all'), count: found.length },
        { id: FAVORITES, name: t('market.favorites'), count: inCategory(FAVORITES).length },
        { id: RECENT, name: t('market.recent'), count: inCategory(RECENT).length },
        { id: UPDATED, name: t('market.recentlyUpdated'), count: inCategory(UPDATED).length }
    ].concat(
        catalog.categories.map(item => ({ ...item, name: categoryName(t, item), count: inCategory(item.id).length }))
    );

    return (
        <>
            <div className="market-tools">
                <SearchField value={text} onChange={setText} onDone={() => setFocus(`market-category-${category}`)} />
                <div className="market-order" role="group" aria-label={t('market.sort')}>
                    {['new', 'name'].map(id => (
                        <FocusButton
                            key={id}
                            className={`market-order-button ${order === id ? 'is-selected' : ''}`}
                            focusKey={`market-order-${id}`}
                            aria-pressed={order === id ? 'true' : 'false'}
                            onClick={() => {
                                setOrder(id);
                                setShown(FIRST_PAGE);
                            }}
                        >
                            {t(`market.order.${id}`)}
                        </FocusButton>
                    ))}
                </div>
            </div>

            <div className="market-chips" role="group" aria-label={t('market.categories')}>
                {chips.map(chip => (
                    <FocusButton
                        key={chip.id}
                        className={`market-chip ${category === chip.id ? 'is-selected' : ''} ${chip.count ? '' : 'is-empty'}`}
                        focusKey={`market-category-${chip.id}`}
                        aria-pressed={category === chip.id ? 'true' : 'false'}
                        onClick={() => changeCategory(chip.id)}
                    >
                        <ChipIcon chip={chip} />
                        <span>{chip.name}</span>
                        <span className="market-chip-count">{chip.count}</span>
                    </FocusButton>
                ))}
            </div>

            <div className="market-fit">
                    {tvVersion && <FocusButton
                        className={`market-chip ${onlyCompatible ? 'is-selected' : ''}`}
                        focusKey="market-only-compatible"
                        aria-pressed={onlyCompatible ? 'true' : 'false'}
                        onClick={() => {
                            setOnlyCompatible(!onlyCompatible);
                            setShown(FIRST_PAGE);
                        }}
                    >
                        <CheckCircleIcon className="market-own-icon" aria-hidden="true" /><span>{t('market.onlyCompatible')}</span>
                    </FocusButton>}
                    {hidden.map(({ id, Icon }) => (
                        <FocusButton
                            key={id}
                            className={`market-chip ${hides[id] ? 'is-selected' : ''}`}
                            focusKey={`market-hide-${id}`}
                            aria-pressed={hides[id] ? 'true' : 'false'}
                            onClick={() => {
                                setHides({ ...hides, [id]: !hides[id] });
                                setShown(FIRST_PAGE);
                            }}
                        >
                            <Icon className="market-own-icon" aria-hidden="true" /><span>{t(`market.hide.${id}`)}</span>
                        </FocusButton>
                    ))}
                    {tvVersion && <p>{t(isLastTv ? 'market.lastTv' : 'market.yourTizen', { version: tvVersion })}</p>}
            </div>

            <h2 className="market-hidden">{t('market.results')}</h2>
            <p className="market-count" role="status">{t(query ? 'market.found' : 'market.count', { count: results.length })}</p>

            {results.length > 0 ? (
                <ul ref={list} className="market-grid">
                    {visible.map(app => {
                        const installing = app.variants.filter(variant => marketCard(variant.file) === activeCard)[0] || null;
                        return (
                            <AppCard
                                key={app.id}
                                app={app}
                                tvVersion={tvVersion}
                                locked={busy}
                                canQueue={busy && !isTv}
                                queuedFiles={app.variants.filter(variant => queuedFiles.indexOf(variant.file) !== -1).map(variant => variant.file).join('|')}
                                installing={installing}
                                operation={installing ? operation : null}
                                isFavorite={favorites.indexOf(app.id) !== -1}
                                onFavorite={toggleFavorite}
                                onInstall={onInstall}
                                onDetails={onDetails}
                            />
                        );
                    })}
                </ul>
            ) : (
                <div className="market-message">
                    <h2>{t(category === FAVORITES && !favorites.length ? 'market.noFavorites.title' : 'market.empty.title')}</h2>
                    <p>{t(category === FAVORITES && !favorites.length ? 'market.noFavorites.text' : 'market.empty.text')}</p>
                    <FocusButton className="market-button" focusKey="market-reset" onClick={reset}>{t('market.empty.action')}</FocusButton>
                </div>
            )}

            {results.length > shown && (
                <div className="market-more">
                    <FocusButton
                        className="market-button"
                        focusKey="market-more"
                        onClick={() => {
                            firstNew.current = shown;
                            setShown(shown + NEXT_PAGE);
                        }}
                    >
                        {t('market.more', { count: Math.min(NEXT_PAGE, results.length - shown) })}
                    </FocusButton>
                    <p>{t('market.shown', { shown, total: results.length })}</p>
                </div>
            )}

            {dialog && dialog.kind === 'root' && (
                <RootDialog
                    label={fullName(dialog.app, dialog.variant)}
                    onClose={() => setDialog(null)}
                    onConfirm={() => {
                        setDialog(null);
                        install(dialog.app, dialog.variant, true);
                    }}
                />
            )}
            {dialog && dialog.kind === 'details' && (isTv ? <DetailsDialog app={dialog.app} variant={dialog.variant} onClose={() => setDialog(null)} /> : (
                <AppDetails
                    key={dialog.app.id}
                    app={dialog.app}
                    variant={dialog.variant}
                    catalog={catalog}
                    tvVersion={tvVersion}
                    canInstall={!activeCard || dialog.app.variants.every(variant => marketCard(variant.file) !== activeCard)}
                    onInstall={install}
                    onOpen={app => setDialog({ kind: 'details', app, variant: app.variants.filter(item => item.installable && !isTooNew(item, tvVersion))[0] || app.variants[0] })}
                    onClose={() => setDialog(null)}
                />
            ))}
        </>
    );
}
