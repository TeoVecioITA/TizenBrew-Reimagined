import { PlusIcon } from '@heroicons/react/20/solid';
import { LinkIcon, ShareIcon } from '@heroicons/react/24/outline';
import { useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../Item.jsx';
import CreateListDialog from './CreateListDialog.jsx';
import LinkDialog from './LinkDialog.jsx';
import OpenListButton from './OpenList.jsx';
import '../../styles/tools.css';

/** Bundles of the user, which are kept and shared as files. */
export default function MyBundlesCard() {
    const { t } = useTranslation();
    const [isCreating, setCreating] = useState(false);
    const [isPasting, setPasting] = useState(false);

    return (
        <section className="market-bundle is-own" aria-labelledby="market-own-title">
            <header className="market-bundle-head">
                <span className="dash-card-icon"><ShareIcon /></span>
                <div className="market-bundle-copy">
                    <h2 id="market-own-title">{t('lists.title')}</h2>
                    <p>{t('lists.text')}</p>
                </div>
                <div className="market-bundle-actions">
                    <FocusButton className="market-button" focusKey="market-list-create" onClick={() => setCreating(true)}>
                        <PlusIcon /><span>{t('lists.create')}</span>
                    </FocusButton>
                    <OpenListButton label={t('lists.open')} focusKey="market-list-open" />
                    <FocusButton className="market-button" focusKey="market-list-link" onClick={() => setPasting(true)}>
                        <LinkIcon /><span>{t('lists.link.open')}</span>
                    </FocusButton>
                </div>
            </header>
            {isPasting && <LinkDialog onClose={() => setPasting(false)} />}
            {isCreating && <CreateListDialog onClose={() => setCreating(false)} />}
        </section>
    );
}
