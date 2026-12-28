import { TvIcon } from '@heroicons/react/24/outline';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'preact-iso';
import { FocusButton } from '../Item.jsx';
import '../../styles/discovery.css';
import '../../styles/tools.css';

export const tvName = (tv, t) => tv.label || tv.name || t('discovery.tv.unnamed');

// The TVs that were connected before. `found` is what the search on the network knows about them now.
export default function SavedTvs({ tvs, found, disabled, onConnect }) {
    const { t } = useTranslation();
    const loc = useLocation();
    if (!tvs.length) return null;

    return (
        <section className="find-tvs" aria-labelledby="saved-tvs-title">
            <div className="saved-head">
                <h2 id="saved-tvs-title">{t('savedTvs.title')}</h2>
                <button type="button" className="saved-manage" onClick={() => loc.route('/ui/dist/index.html/tools')}>{t('savedTvs.manage')}</button>
            </div>
            <ul className="find-list">
                {tvs.map(tv => {
                    const seen = found.filter(item => item.id === tv.id || item.ip === tv.ip)[0];
                    const name = tvName(tv, t);
                    return (
                        <li key={tv.id} className={`find-tv ${seen ? `is-${seen.state}` : ''}`}>
                            <span className="find-tv-icon"><TvIcon aria-hidden="true" /></span>
                            <div className="find-tv-copy">
                                <p className="find-tv-name" dir="auto">{name}</p>
                                <p className="find-tv-ip">{tv.model ? `${tv.ip} · ${tv.model}` : tv.ip}</p>
                                {seen && <p className="find-tv-state">{t(`discovery.tv.states.${seen.state}`, { host: seen.hostIp, address: seen.localAddress })}</p>}
                            </div>
                            <FocusButton
                                className="find-connect"
                                focusKey={`saved-connect-${tv.id}`}
                                aria-label={t('discovery.tv.connectTo', { name })}
                                disabled={disabled}
                                onClick={() => onConnect(tv.ip)}
                            >
                                {t('discovery.tv.connect')}
                            </FocusButton>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
