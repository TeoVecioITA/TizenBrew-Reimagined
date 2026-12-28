import { useTranslation } from 'react-i18next';
import { ArrowRightIcon, ComputerDesktopIcon, TvIcon } from '@heroicons/react/24/outline';
import { ReadingStop } from './focus.jsx';
import { EXAMPLE_IP } from './steps.js';

const rows = [
    { id: 'pc', From: ComputerDesktopIcon, To: TvIcon },
    { id: 'tv', From: TvIcon, To: ComputerDesktopIcon },
];

export default function IpMap({ active }) {
    const { t } = useTranslation();
    return (
        <ReadingStop as="section" className="guide-ipmap" aria-label={t('setupGuide.ipMap.title')}>
            <h3>{t('setupGuide.ipMap.title')}</h3>
            {rows.map(({ id, From, To }) => (
                <div key={id} className={`guide-ipmap-row guide-ipmap-${id} ${active === id ? 'is-active' : ''}`}>
                    <div className="guide-ipmap-end">
                        <From className="h-6 w-6" aria-hidden="true" />
                        <p><strong>{t(`setupGuide.ipMap.${id}.from`)}</strong><code>{EXAMPLE_IP[id]}</code></p>
                    </div>
                    <span className="guide-ipmap-arrow">
                        <ArrowRightIcon className="h-5 w-5" aria-hidden="true" />
                        <span className="sr-only">{t('setupGuide.ipMap.goesTo')}</span>
                    </span>
                    <div className="guide-ipmap-end">
                        <To className="h-6 w-6" aria-hidden="true" />
                        <p><strong>{t(`setupGuide.ipMap.${id}.to`)}</strong><span>{t(`setupGuide.ipMap.${id}.where`)}</span></p>
                    </div>
                    {active === id && <span className="guide-ipmap-now">{t('setupGuide.ipMap.now')}</span>}
                </div>
            ))}
            <p className="guide-ipmap-note">{t('setupGuide.ipMap.note')}</p>
        </ReadingStop>
    );
}
