import { CheckIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import Flag from './Flag.jsx';
import { FocusButton } from './Item.jsx';
import { isTv } from './useInstaller.js';

const languages = [
    { code: 'en', name: 'English' },
    { code: 'fr', name: 'Français' },
    { code: 'it', name: 'Italiano' },
    { code: 'nl', name: 'Nederlands' },
    { code: 'sr', name: 'Srpski' },
    { code: 'tr', name: 'Türkçe' },
    { code: 'vi', name: 'Tiếng Việt' },
];

const keys = { enter: 13, escape: 27, space: 32, end: 35, home: 36, up: 38, down: 40, tab: 9, tvBack: 10009 };

function plain(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function LanguageMenu() {
    const { t, i18n } = useTranslation();
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const root = useRef(null);
    const list = useRef(null);
    const search = useRef({ text: '', time: 0 });
    const current = (i18n.resolvedLanguage || 'en').split('-')[0];
    const selected = Math.max(0, languages.findIndex(language => language.code === current));

    useEffect(() => {
        document.documentElement.lang = current;
    }, [current]);

    useEffect(() => {
        if (!open) return;
        // The list holds the real focus, so its key handler also receives the TV remote.
        list.current.focus();
        const closeOutside = (event) => {
            if (!root.current.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', closeOutside);
        document.addEventListener('touchstart', closeOutside);
        return () => {
            document.removeEventListener('mousedown', closeOutside);
            document.removeEventListener('touchstart', closeOutside);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const option = list.current.children[active];
        if (option.offsetTop < list.current.scrollTop) list.current.scrollTop = option.offsetTop;
        else if (option.offsetTop + option.offsetHeight > list.current.scrollTop + list.current.clientHeight) {
            list.current.scrollTop = option.offsetTop + option.offsetHeight - list.current.clientHeight;
        }
    }, [open, active]);

    function openMenu() {
        setActive(selected);
        setOpen(true);
    }

    function close() {
        setOpen(false);
        // On the TV the trigger is already highlighted by the spatial navigation.
        if (!isTv) root.current.querySelector('button').focus();
    }

    function choose(index) {
        const language = languages[index].code;
        try { localStorage.setItem('tizenbrew-language', language); } catch (_) { }
        i18n.changeLanguage(language);
        close();
    }

    function onTriggerKeyDown(event) {
        if (isTv || open || (event.keyCode !== keys.down && event.keyCode !== keys.up)) return;
        event.preventDefault();
        openMenu();
    }

    function onListKeyDown(event) {
        const key = event.keyCode;
        const last = languages.length - 1;
        event.stopPropagation();
        if (key === keys.tab) return setOpen(false);

        if (key === keys.down) setActive(Math.min(active + 1, last));
        else if (key === keys.up) setActive(Math.max(active - 1, 0));
        else if (key === keys.home) setActive(0);
        else if (key === keys.end) setActive(last);
        else if (key === keys.escape || key === keys.tvBack) close();
        else if (key === keys.enter || key === keys.space) {
            // A held key would pick the first option right after opening the menu.
            if (!event.repeat) choose(active);
        } else if (event.key && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const now = Date.now();
            const typed = plain(event.key);
            const text = now - search.current.time < 600 ? search.current.text + typed : typed;
            search.current = { text, time: now };
            // One letter moves on to the next match, more letters refine the current one.
            const from = text.length === 1 ? active + 1 : active;
            for (let step = 0; step <= last; step++) {
                const index = (from + step) % languages.length;
                if (plain(languages[index].name).indexOf(text) === 0) {
                    setActive(index);
                    break;
                }
            }
        } else return;
        event.preventDefault();
    }

    return (
        <div ref={root} className="dash-language" onKeyDown={onTriggerKeyDown}>
            <FocusButton
                className="dash-icon-button dash-language-trigger"
                focusKey="dash-language"
                aria-haspopup="listbox"
                aria-expanded={open ? 'true' : 'false'}
                aria-label={`${t('language.label')}: ${languages[selected].name}`}
                onClick={() => (open ? close() : openMenu())}
            >
                <Flag code={languages[selected].code} />
                <span className="dash-language-name">{languages[selected].name}</span>
                <span className="dash-language-code">{current.toUpperCase()}</span>
                <ChevronDownIcon className={`dash-language-chevron ${open ? 'is-open' : ''}`} />
            </FocusButton>
            {open && (
                <ul
                    ref={list}
                    className="dash-language-list"
                    role="listbox"
                    tabIndex={-1}
                    aria-label={t('language.label')}
                    aria-activedescendant={`dash-language-${languages[active].code}`}
                    onKeyDown={onListKeyDown}
                >
                    {languages.map((language, index) => (
                        <li
                            key={language.code}
                            id={`dash-language-${language.code}`}
                            role="option"
                            lang={language.code}
                            aria-selected={index === selected ? 'true' : 'false'}
                            className={`dash-language-option ${index === active ? 'is-active' : ''} ${index === selected ? 'is-selected' : ''}`}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => choose(index)}
                        >
                            <Flag code={language.code} />
                            <span>{language.name}</span>
                            {index === selected && <CheckIcon className="dash-language-check" />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
