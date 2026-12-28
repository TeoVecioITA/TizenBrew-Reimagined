import { CheckIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../Item.jsx';
import { isTv } from '../useInstaller.js';

const keys = { tab: 9, enter: 13, escape: 27, space: 32, end: 35, home: 36, up: 38, down: 40, tvBack: 10009 };

// Works like LanguageMenu.jsx.
export default function VariantPicker({ id, variants, selected, disabled, hint, describe, onOpenChange, onChange }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [upwards, setUpwards] = useState(false);
    const root = useRef(null);
    const list = useRef(null);
    const selectedIndex = variants.indexOf(selected);

    useEffect(() => {
        onOpenChange(open);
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
        const rect = root.current.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom;
        setUpwards(below < 300 && rect.top - 100 > below);
        setActive(selectedIndex);
        setOpen(true);
    }

    function close() {
        setOpen(false);
        // On the TV the trigger is already highlighted by the spatial navigation.
        if (!isTv) root.current.querySelector('button').focus();
    }

    function choose(index) {
        onChange(variants[index]);
        close();
    }

    function onTriggerKeyDown(event) {
        if (isTv || open || disabled || (event.keyCode !== keys.down && event.keyCode !== keys.up)) return;
        event.preventDefault();
        openMenu();
    }

    function onListKeyDown(event) {
        const key = event.keyCode;
        const last = variants.length - 1;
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
        } else return;
        event.preventDefault();
    }

    return (
        <div ref={root} className="market-picker" onKeyDown={onTriggerKeyDown}>
            <p className="market-picker-label" aria-hidden="true">{t('market.variant')}</p>
            <FocusButton
                className="market-picker-trigger"
                focusKey={`${id}-variant`}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open ? 'true' : 'false'}
                aria-label={`${t('market.variant')}: ${selected.label}`}
                onClick={() => (open ? close() : openMenu())}
            >
                <span className="market-picker-value" dir="auto">{selected.label}</span>
                <ChevronDownIcon className={`market-picker-chevron ${open ? 'is-open' : ''}`} />
            </FocusButton>
            {hint && <p className="market-card-hint">{hint}</p>}
            {open && (
                <ul
                    ref={list}
                    className={`market-picker-list ${upwards ? 'is-up' : ''}`}
                    role="listbox"
                    tabIndex={-1}
                    aria-label={t('market.variant')}
                    aria-activedescendant={`${id}-variant-${active}`}
                    onKeyDown={onListKeyDown}
                >
                    {variants.map((variant, index) => (
                        <li
                            key={variant.file}
                            id={`${id}-variant-${index}`}
                            role="option"
                            aria-selected={index === selectedIndex ? 'true' : 'false'}
                            className={`market-picker-option ${index === active ? 'is-active' : ''} ${index === selectedIndex ? 'is-selected' : ''}`}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => choose(index)}
                        >
                            <span className="market-picker-copy">
                                <span dir="auto">{variant.label}</span>
                                <span className="market-picker-note">{describe(variant)}</span>
                            </span>
                            {index === selectedIndex && <CheckIcon className="market-picker-check" />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
