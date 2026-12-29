import { useContext } from 'preact/hooks';
import { GlobalStateContext } from './ClientContext.jsx';
import bundle from '../../../services/tizenbrew-installer-service/utils/bundle.json';

export const isTv = typeof tizen !== 'undefined';
export const homePath = isTv ? '/ui/dist/index.html/' : '/ui/dist/index.html/desktop';

const runningStates = [
    'installStatus.preparing',
    'installStatus.fetching',
    'installStatus.resigning',
    'installStatus.parsing',
    'installStatus.installing',
    'installStatus.uninstalling',
];

export function isRunning(operation) {
    return runningStates.indexOf(operation) !== -1;
}

// Only for the moment between the click and the answer of the service. Afterwards the job says which card it is.
let clickedCard = null;

export const marketCard = file => `market:${file}`;
export const bundleCard = repo => `bundle:${repo.toLowerCase()}`;
export const removeCard = packageId => `remove:${packageId}`;

function cardOf(job) {
    if (job.kind === 'remove') return removeCard(job.packageId);
    if (job.marketFile) return marketCard(job.marketFile);
    const repo = (job.repo || '').toLowerCase();
    if (repo === 'reisxd/tizenbrew' || job.packageId === 'xvvl3S1bvH') return 'tizenbrew';
    if (repo === 'reisxd/tizenbrewinstaller' || job.packageId === 'xvvl3S1bTI') return 'installer';
    if (bundle.apps.some(app => app.repo.toLowerCase() === repo)) return bundleCard(repo);
    if (repo) return 'github';
    return isTv ? 'usb' : 'file';
}

export function useInstaller() {
    const { state } = useContext(GlobalStateContext);
    const { state: operation, job, installPending, queue } = state.sharedData;
    const running = !!job && job.running;
    // Between two apps of the queue nothing is running for a moment.
    const busy = running || installPending || queue.items.some(item => item.state === 'running');

    function start(card, message) {
        // The client is asked too: the state here only changes at the next render, too late for a double click.
        if (busy || !state.client || state.client.isBusy()) return false;
        clickedCard = card;
        return state.client.send(message);
    }

    return {
        busy,
        activeCard: running ? cardOf(job) : installPending ? clickedCard : null,
        operation: running && isRunning(operation) ? operation : null,
        start
    };
}

// The spatial navigation library cancels Enter and the arrow keys for the whole page.
// That is right for a TV remote, but on a computer it breaks buttons, text fields and scrolling.
export function keepNativeKeys(event) {
    if (!isTv && (event.keyCode === 13 || (event.keyCode >= 37 && event.keyCode <= 40))) event.stopPropagation();
}
