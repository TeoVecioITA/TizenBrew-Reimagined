import { ArrowDownTrayIcon, LinkIcon, PlusIcon, RectangleStackIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import bundle from '../../../../services/tizenbrew-installer-service/utils/bundle.json';
import { GlobalStateContext } from '../ClientContext.jsx';
import { saveFile } from '../files.js';
import ToolDialog, { DialogButton, DialogField } from '../tools/ToolDialog.jsx';
import { useInstaller } from '../useInstaller.js';
import { copyText } from '../alerts/ProblemDialog.jsx';
import AppChoice from './AppChoice.jsx';
import { MAX_LIST_APPS, readRepo, resolveApps, sourceOf, writeList } from './appList.js';
import { createBundleLink } from './bundleLink.js';
import { useFavorites } from './favorites.js';
import { useMarket } from './useMarket.js';

/** Puts a bundle together from the favorites, the apps on the TV and repositories, and saves it as a file. */
export default function CreateListDialog({ onClose }) {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { catalog } = useMarket();
    const { busy } = useInstaller();
    const favorites = useFavorites();
    const [name, setName] = useState('');
    const [isNameMissing, setNameMissing] = useState(false);
    const [chosen, setChosen] = useState({});
    const [added, setAdded] = useState([]);
    const [repo, setRepo] = useState('');
    const [isRepoWrong, setRepoWrong] = useState(false);
    const [onTv, setOnTv] = useState([]);
    const { connectedToTV } = state.sharedData;

    useEffect(() => {
        if (!connectedToTV || busy) return;
        let isOpen = true;
        state.client.loadMyApps().then(result => { if (isOpen && result.apps) setOnTv(result.apps.filter(sourceOf)); });
        return () => { isOpen = false; };
    }, [connectedToTV]);

    const groups = useMemo(() => {
        const find = apps => (catalog ? resolveApps(apps, catalog) : apps.filter(app => app.repo).map(app => ({ ...app, key: `repo:${app.repo.toLowerCase()}` })))
            .filter(app => app.state !== 'missing');
        const favoriteApps = catalog ? catalog.apps.filter(app => favorites.indexOf(app.id) !== -1)
            .map(app => app.variants.filter(variant => variant.installable)[0]).filter(Boolean).map(variant => ({ marketFile: variant.file })) : [];
        const seen = {};
        return [
            { id: 'added', title: t('lists.fromGitHub'), apps: find(added) },
            { id: 'favorites', title: t('market.favorites'), apps: find(favoriteApps) },
            { id: 'tv', title: t('lists.onTheTv'), apps: find(onTv) },
            { id: 'bundle', title: t('bundle.title'), apps: find(bundle.apps) }
        ].map(group => ({
            ...group,
            apps: group.apps.filter(app => {
                if (seen[app.key]) return false;
                seen[app.key] = true;
                return true;
            })
        })).filter(group => group.apps.length);
    }, [catalog, favorites, onTv, added, t]);

    const all = groups.reduce((list, group) => list.concat(group.apps), []);
    const selected = all.filter(app => chosen[app.key]).slice(0, MAX_LIST_APPS);
    const toggle = key => setChosen(current => ({ ...current, [key]: !current[key] }));

    function addRepo(event) {
        event.preventDefault();
        const found = readRepo(repo);
        setRepoWrong(!found);
        if (!found) return;
        setAdded(current => (current.some(app => app.repo.toLowerCase() === found.toLowerCase()) ? current : current.concat({ name: found.split('/')[1], repo: found })));
        setChosen(current => ({ ...current, [`repo:${found.toLowerCase()}`]: true }));
        setRepo('');
    }

    function checkName() {
        if (name.trim()) return true;
        setNameMissing(true);
        document.getElementById('tool-field-list-name').focus();
        return false;
    }

    function copyLink() {
        if (!checkName()) return;
        copyText(createBundleLink(name, selected)).then(
            () => {
                dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'success', key: 'lists.link.copied' } });
                onClose();
            },
            () => dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'error', key: 'alerts.copy.failed' } })
        );
    }

    function save() {
        if (!checkName()) return;
        const { file, apps } = writeList(name, selected);
        saveFile(file);
        dispatch({ type: 'ADD_NOTIFICATION', payload: { type: 'success', key: 'lists.saved', args: { file: file.name, apps: apps.length } } });
        onClose();
    }

    return (
        <ToolDialog
            name="create-list"
            title={t('lists.create')}
            icon={<RectangleStackIcon aria-hidden="true" />}
            closeOnBackdrop={false}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-create-list-cancel" onClick={onClose}>{t('dashboard.cancel')}</DialogButton>
                    <DialogButton focusKey="tool-create-list-link" disabled={!selected.length} onClick={copyLink}>
                        <LinkIcon aria-hidden="true" /><span>{t('lists.link.copy')}</span>
                    </DialogButton>
                    <DialogButton focusKey="tool-create-list-ok" variant="primary" disabled={!selected.length} onClick={save}>
                        <ArrowDownTrayIcon aria-hidden="true" /><span>{t('lists.save', { apps: selected.length })}</span>
                    </DialogButton>
                </>
            )}
        >
            <DialogField
                name="list-name"
                autoFocus
                maxLength="60"
                label={t('lists.name')}
                placeholder={t('lists.namePlaceholder')}
                error={isNameMissing && t('lists.nameMissing')}
                value={name}
                onInput={event => { setName(event.currentTarget.value); setNameMissing(false); }}
            />
            <form className="app-choice-add" onSubmit={addRepo}>
                <DialogField
                    name="list-repo"
                    autoComplete="off"
                    spellCheck="false"
                    label={t('lists.addRepo')}
                    placeholder="reisxd/TizenBrew"
                    error={isRepoWrong && t('lists.repoInvalid')}
                    value={repo}
                    onInput={event => { setRepo(event.currentTarget.value); setRepoWrong(false); }}
                />
                <button type="submit" className="market-button"><PlusIcon aria-hidden="true" /><span>{t('lists.add')}</span></button>
            </form>
            {groups.map(group => (
                <section key={group.id} className="app-choice-group">
                    <h3>{group.title}</h3>
                    <ul className="app-choice">
                        {group.apps.map(app => <AppChoice key={app.key} app={app} text={app.repo} checked={!!chosen[app.key]} onChange={() => toggle(app.key)} />)}
                    </ul>
                </section>
            ))}
            <p className="tool-help">{t('lists.createHint')}</p>
        </ToolDialog>
    );
}
