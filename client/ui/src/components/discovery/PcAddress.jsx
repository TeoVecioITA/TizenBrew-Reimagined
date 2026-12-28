import { ComputerDesktopIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import CopyValue from '../guide/CopyValue.jsx';
import { isTv } from '../useInstaller.js';
import { useDiscovery } from './useDiscovery.js';
import '../../styles/guide.css';
import '../../styles/discovery.css';

// The address to enter on the TV, and a warning when this computer has more than one.
export default function PcAddress() {
    const { t } = useTranslation();
    const { discovery, adapters, pcAddress, serviceConnected } = useDiscovery();
    const used = adapters.filter(adapter => adapter.address === pcAddress)[0];
    const others = adapters.filter(adapter => adapter !== used);

    if (!used) {
        // The installer on the TV cannot know the address of a computer.
        const isLoading = !isTv && serviceConnected && !discovery;
        return (
            <div className="find-pc">
                <p className="find-pc-text">{t(isLoading ? 'discovery.pc.loading' : 'discovery.pc.manual')}</p>
                {!isLoading && <CopyValue value="ipconfig" />}
            </div>
        );
    }

    return (
        <div className="find-pc">
            <div className="find-pc-main">
                <span className="find-pc-icon"><ComputerDesktopIcon aria-hidden="true" /></span>
                <div className="find-pc-copy">
                    <p className="find-pc-label">{t('discovery.pc.label')}</p>
                    <p className="find-pc-adapter">{t('discovery.pc.adapter', { name: used.name })}</p>
                </div>
            </div>
            <CopyValue value={used.address} />
            {others.length > 0 && (
                <div className="find-warning" role="note">
                    <ExclamationTriangleIcon aria-hidden="true" />
                    <div>
                        <p className="find-warning-title">{t('discovery.warning.title', { count: adapters.length })}</p>
                        <p>{t('discovery.warning.text', { address: used.address, name: used.name })}</p>
                        <p className="find-warning-label">{t('discovery.warning.others')}</p>
                        <ul>
                            {others.map(adapter => (
                                <li key={`${adapter.name}-${adapter.address}`}>
                                    <span>{adapter.name}{adapter.kind === 'virtual' && ` (${t('discovery.warning.virtual')})`}</span>
                                    <code>{adapter.address}</code>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
        </div>
    );
}
