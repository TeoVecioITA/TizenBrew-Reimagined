import { useTranslation } from 'react-i18next';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { GuideButton, GuideLink, ReadingStop } from './focus.jsx';
import CopyValue from './CopyValue.jsx';
import GuidePictures from './GuidePictures.jsx';
import { LINKS, TROUBLES } from './steps.js';

export default function Troubleshooting({ open, onToggle }) {
    const { t } = useTranslation();
    return (
        <section className="guide-help" aria-labelledby="guide-help-title">
            <ReadingStop as="h2" id="guide-help-title" focusKey="guide-help" domFocus={true}>{t('setupGuide.troubleshooting.title')}</ReadingStop>
            {TROUBLES.map(({ id, raw, copy, pictures, visual }) => {
                const isOpen = open === id;
                const base = `setupGuide.troubleshooting.${id}`;
                return (
                    <div key={id} className={`guide-help-item ${isOpen ? 'is-open' : ''}`}>
                        <h3>
                            <GuideButton
                                focusKey={`guide-help-${id}`}
                                id={`guide-help-button-${id}`}
                                aria-expanded={isOpen}
                                aria-controls={`guide-help-panel-${id}`}
                                onClick={() => onToggle(isOpen ? null : id)}
                            >
                                <span>{t(`${base}.title`)}</span>
                                <ChevronDownIcon className="h-5 w-5" aria-hidden="true" />
                            </GuideButton>
                        </h3>
                        <div id={`guide-help-panel-${id}`} role="region" aria-labelledby={`guide-help-button-${id}`} hidden={!isOpen}>
                            {isOpen && (
                                <>
                                    <ReadingStop>
                                        {raw && <code className="guide-raw">{raw}</code>}
                                        <p>{t(`${base}.cause`)}</p>
                                        <ol>{[].concat(t(`${base}.fixes`, { returnObjects: true })).map((fix, index) => <li key={index}>{fix}</li>)}</ol>
                                        <GuidePictures pictures={pictures} visual={visual} />
                                    </ReadingStop>
                                    {copy && <CopyValue value={copy} />}
                                </>
                            )}
                        </div>
                    </div>
                );
            })}
            <p className="guide-help-more">
                {t('setupGuide.troubleshooting.more')} <GuideLink href={LINKS.discord} className="guide-link">{t('setupGuide.discord')}</GuideLink>
            </p>
        </section>
    );
}
