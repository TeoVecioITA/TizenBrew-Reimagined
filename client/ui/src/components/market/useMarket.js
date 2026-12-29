import { useContext, useEffect, useMemo } from 'preact/hooks';
import { GlobalStateContext } from '../ClientContext.jsx';
import { isTv } from '../useInstaller.js';
import { Events } from '../WebSocketClient.js';
import { prepareCatalog } from './catalog.js';

export const marketPath = '/ui/dist/index.html/marketplace';

const ANSWER_TIMEOUT = 60000;
// The status of the TV arrives right after the connection to the service. Waiting for it saves a second request.
const REQUEST_DELAY = 150;
const empty = { status: 'idle', data: null, error: null, tv: null };

function ownTizenVersion() {
    try { return tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version') || null; } catch (_) { return null; }
}

// Reads the catalog without asking for it, so the dashboard does not download anything by itself.
export function useMarketData() {
    const { state } = useContext(GlobalStateContext);
    const market = state.sharedData.market || empty;
    const catalog = useMemo(() => (market.data ? prepareCatalog(market.data) : null), [market.data]);
    const { connectedToTV, connection } = state.sharedData;
    const tv = connectedToTV && connection ? connection.ip : null;
    const reported = (market.data && market.data.tvVersion) || null;
    // Without a connected TV the service compares the apps with the one that was connected last.
    const tvVersion = isTv ? reported || ownTizenVersion() : !tv || market.tv === tv ? reported : null;
    return { market, catalog, tv, tvVersion };
}

export function useMarket() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { market, catalog, tv, tvVersion } = useMarketData();
    const { client } = state;
    const { serviceConnected } = state.sharedData;
    const { status, data, error } = market;
    const setMarket = payload => dispatch({ type: 'SET_MARKET', payload });

    function request(refresh) {
        setMarket({ status: 'loading', error: null, tv });
        if (client.send({ type: Events.MarketCatalog, payload: { refresh } }) === false) {
            setMarket({ status: 'error', error: { code: 'MARKET_UNAVAILABLE' } });
        }
    }

    useEffect(() => {
        if (!client || !serviceConnected) {
            // The answer to a request that was on its way is lost with the connection.
            if (status === 'loading') setMarket({ status: 'error', error: { code: 'SERVICE_OFFLINE' } });
            return;
        }
        const wasOffline = status === 'error' && !!error && error.code === 'SERVICE_OFFLINE';
        // The order of the packages and the reported Tizen version depend on the connected TV.
        const isOtherTv = !!data && status !== 'loading' && !!tv && market.tv !== tv;
        if (status !== 'idle' && !wasOffline && !isOtherTv) return;
        const timer = setTimeout(() => request(false), REQUEST_DELAY);
        return () => clearTimeout(timer);
    }, [client, serviceConnected, status, tv]);

    useEffect(() => {
        if (status !== 'loading') return;
        const timer = setTimeout(() => setMarket({ status: 'error', error: { code: 'MARKET_UNAVAILABLE' } }), ANSWER_TIMEOUT);
        return () => clearTimeout(timer);
    }, [status, market.tv]);

    return {
        catalog,
        status,
        error,
        serviceConnected,
        stale: !!data && data.stale === true,
        generatedAt: data && data.generatedAt,
        tvVersion,
        isLastTv: !isTv && !tv,
        retry: () => { if (client && serviceConnected) request(true); }
    };
}
