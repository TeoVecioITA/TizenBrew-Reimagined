import { useContext, useEffect } from 'preact/hooks';
import { GlobalStateContext } from '../ClientContext.jsx';
import { useInstaller } from '../useInstaller.js';

// Asks the connected TV for its apps, now and after every install, so that updates are known without opening My apps.
export default function AppWatch() {
    const { state } = useContext(GlobalStateContext);
    const { client } = state;
    const { connectedToTV, connection, queue, serviceConnected } = state.sharedData;
    const { busy } = useInstaller();
    const isQuiet = !busy && !queue.items.some(item => item.state === 'waiting' && !queue.paused);

    useEffect(() => {
        if (!client || !serviceConnected || !connectedToTV || !isQuiet) return;
        const timer = setTimeout(() => client.loadMyApps(), 1500);
        return () => clearTimeout(timer);
    }, [client, serviceConnected, connectedToTV, connection.ip, isQuiet]);

    return null;
}
