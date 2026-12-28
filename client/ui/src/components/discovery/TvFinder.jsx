import { ArrowPathIcon, MagnifyingGlassIcon, TvIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../Item.jsx';
import { isTv } from '../useInstaller.js';
import { useDiscovery } from './useDiscovery.js';
import '../../styles/discovery.css';

// TVs found on the network, each with what is still missing before it can be connected.
// `skip` are the IDs and addresses of TVs that the page already shows.
export default function TvFinder({ onConnect, skip = [] }) {
    const { t } = useTranslation();
    const { discovery, tvs, pcAddress, isConnecting, isConnected, serviceConnected, connect, searchAgain } = useDiscovery();
    if (isTv || !serviceConnected || isConnected || !discovery) return null;

    const { status, networks } = discovery;
    const shown = tvs.filter(tv => skip.indexOf(tv.id) === -1 && skip.indexOf(tv.ip) === -1);
    const isStopped = status === 'stopped';
    const isReady = tvs.length > 0 && tvs[0].state === 'ready';
    // Without a network there is nothing to search.
    const hasNetwork = networks.length > 0 || tvs.length > 0;

    return (
        <section className="find-tvs" aria-label={t('discovery.tv.title')}>
            {shown.length > 0 && (
                <ul className="find-list" aria-live="polite">
                    {shown.map(tv => (
                        <li key={tv.ip} className={`find-tv is-${tv.state}`}>
                            <span className="find-tv-icon"><TvIcon aria-hidden="true" /></span>
                            <div className="find-tv-copy">
                                <p className="find-tv-name" dir="auto">{tv.name || t('discovery.tv.unnamed')}</p>
                                <p className="find-tv-ip">{tv.model ? `${tv.ip} · ${tv.model}` : tv.ip}</p>
                                <p className="find-tv-state">{t(`discovery.tv.states.${tv.state}`, { host: tv.hostIp, address: tv.localAddress || pcAddress })}</p>
                            </div>
                            {tv.state === 'ready' && (
                                <FocusButton
                                    className="find-connect"
                                    focusKey={`find-connect-${tv.ip}`}
                                    aria-label={t('discovery.tv.connectTo', { name: tv.name || tv.ip })}
                                    disabled={isConnecting}
                                    onClick={() => { if (connect(tv.ip) && onConnect) onConnect(tv.ip); }}
                                >
                                    {t('discovery.tv.connect')}
                                </FocusButton>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {(isStopped || !isReady) && <div className="find-status">
                {isStopped || !hasNetwork
                    ? <MagnifyingGlassIcon aria-hidden="true" />
                    : <ArrowPathIcon className="find-spinner" aria-hidden="true" />}
                <p role="status">
                    {isStopped ? t('discovery.search.stopped')
                        : !hasNetwork ? t('discovery.search.noNetwork')
                            : tvs.length ? t('discovery.search.updating')
                                : t(discovery.rounds > 1 ? 'discovery.search.notYet' : 'discovery.search.running', { networks: networks.join(', ') })}
                </p>
                {isStopped && <FocusButton className="find-again" focusKey="find-again" onClick={searchAgain}>{t('discovery.search.again')}</FocusButton>}
            </div>}
        </section>
    );
}
