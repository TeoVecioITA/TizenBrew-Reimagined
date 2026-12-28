import { useContext, useEffect } from 'preact/hooks';
import { GlobalStateContext } from '../ClientContext.jsx';
import { isTv } from '../useInstaller.js';
import { Events } from '../WebSocketClient.js';

const lastIpKey = 'tizenbrew-last-ip';

export function readLastIp() {
    try { return localStorage.getItem(lastIpKey) || ''; } catch (_) { return ''; }
}

// Asks the service for the addresses of this computer and to look for TVs, as long as the page is open.
export function useDiscovery() {
    const { state } = useContext(GlobalStateContext);
    const { client } = state;
    const { discovery, connection, serviceConnected } = state.sharedData;

    useEffect(() => {
        if (isTv || !client) return;
        return client.watchTvs(readLastIp);
    }, [client]);

    function connect(address) {
        try { localStorage.setItem(lastIpKey, address); } catch (_) { }
        return client.send({ type: Events.ConnectToTV, payload: address });
    }

    const { network, tvs } = discovery || { network: null, tvs: [] };
    // Once a TV is known, the address it sees is certain and replaces the general recommendation.
    const seen = tvs.map(tv => tv.localAddress).filter(address => network && network.adapters.some(adapter => adapter.address === address))[0];
    return {
        discovery,
        tvs,
        adapters: network ? network.adapters : [],
        pcAddress: seen || (network && network.recommended) || null,
        isConnecting: connection.status === 'CONNECTING' || connection.status === 'RECONNECTING',
        isConnected: connection.status === 'CONNECTED',
        serviceConnected,
        connect,
        searchAgain: () => client && client.sendWatch()
    };
}
