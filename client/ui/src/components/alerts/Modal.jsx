import { useEffect, useRef } from 'preact/hooks';
import { FocusContext, doesFocusableExist, getCurrentFocusKey, setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { XMarkIcon } from '@heroicons/react/24/solid';
import { useTranslation } from 'react-i18next';
import { isTV } from './problems.js';
import '../../styles/alerts.css';

const KEY = { TAB: 9, ENTER: 13, ESCAPE: 27, UP: 38, DOWN: 40, TV_BACK: 10009 };
const SCROLL_STEP = 90;

// Every focusKey here is explicit: pages call setFocus('sn:focusable-item-1'), and an automatic key
// would shift that numbering away from the header's Home button.
export function DialogButton({ focusKey, variant = 'secondary', className = '', children, ...props }) {
    const { ref, focused, focusSelf } = useFocusable({ focusKey, focusable: !props.disabled });

    useEffect(() => {
        if (focused && document.activeElement !== ref.current) ref.current.focus();
    }, [focused]);

    return (
        <button
            {...props}
            ref={ref}
            type="button"
            className={`alert-btn alert-btn-${variant} ${focused ? 'is-focused' : ''} ${className}`}
            onFocusIn={() => { if (!focused) focusSelf(); }}
        >
            {children}
        </button>
    );
}

export default function Modal({ name, title, icon, tone = 'info', initialFocus, closeOnBackdrop = true, onClose, footer, children }) {
    const { t } = useTranslation();
    const { ref, focusKey, focusSelf, hasFocusedChild } = useFocusable({
        focusKey: `alert-modal-${name}`,
        isFocusBoundary: true,
        trackChildren: true,
        saveLastFocusedChild: false,
        preferredChildFocusKey: initialFocus
    });
    const bodyRef = useRef(null);
    const latest = useRef({});
    latest.current = { onClose, focusSelf, hasFocusedChild };

    useEffect(() => {
        const opener = document.activeElement;
        const previousKey = getCurrentFocusKey();
        // When the page renders again right after the dialog opened, this runs before the buttons have registered.
        const timer = setTimeout(() => latest.current.focusSelf(), 0);

        return () => {
            clearTimeout(timer);
            if (isTV && previousKey && doesFocusableExist(previousKey)) setFocus(previousKey);
            if (opener && opener !== document.body && document.body.contains(opener)) opener.focus();
        };
    }, []);

    useEffect(() => {
        function scrollBody(direction) {
            const body = bodyRef.current;
            const end = body.scrollHeight - body.clientHeight;
            const canScroll = direction > 0 ? body.scrollTop < end - 1 : body.scrollTop > 0;
            if (canScroll) body.scrollTop += direction * SCROLL_STEP;
            return canScroll;
        }

        function moveTab(event) {
            const items = Array.prototype.slice.call(ref.current.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea'));
            const index = items.indexOf(document.activeElement);
            const isLeaving = event.shiftKey ? index <= 0 : index === items.length - 1;
            if (index !== -1 && !isLeaving) return false;
            const target = event.shiftKey ? items[items.length - 1] : items[0];
            if (target) target.focus();
            return true;
        }

        // Listening in the capture phase keeps the keys away from main.jsx and from the spatial navigation,
        // which would otherwise act on the page behind the dialog.
        function onKeyDown(event) {
            const active = document.activeElement;
            let handled = true;

            // Text fields need their own keys, also Enter to send the form.
            if (/^(?:INPUT|TEXTAREA)$/.test(event.target.tagName) && [KEY.ESCAPE, KEY.TAB, KEY.TV_BACK].indexOf(event.keyCode) === -1) {
                event.stopPropagation();
                return;
            }
            switch (event.keyCode) {
                case KEY.ESCAPE:
                case KEY.TV_BACK:
                    latest.current.onClose();
                    break;
                case KEY.ENTER:
                    // On a computer the browser clicks the focused button. A key still pressed from the page must not confirm the dialog.
                    handled = isTV || event.repeat;
                    if (isTV && !event.repeat && active && active !== ref.current && ref.current.contains(active)) active.click();
                    break;
                case KEY.TAB:
                    handled = moveTab(event);
                    if (!handled) event.stopPropagation();
                    break;
                case KEY.UP:
                case KEY.DOWN:
                    handled = scrollBody(event.keyCode === KEY.DOWN ? 1 : -1);
                    break;
                default:
                    handled = false;
            }

            if (handled) {
                event.preventDefault();
                event.stopPropagation();
            } else if (event.keyCode >= 37 && event.keyCode <= 40 && !latest.current.hasFocusedChild) {
                event.preventDefault();
                event.stopPropagation();
                latest.current.focusSelf();
            }
        }

        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, []);

    return (
        <div
            className={`alert-backdrop ${isTV ? 'is-tv' : ''}`}
            onMouseDown={(event) => {
                if (event.target !== event.currentTarget) return;
                event.preventDefault();
                if (closeOnBackdrop) onClose();
            }}
        >
            <FocusContext.Provider value={focusKey}>
                <section
                    ref={ref}
                    className={`alert-modal alert-tone-${tone}`}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={`alert-modal-${name}-title`}
                    aria-describedby={`alert-modal-${name}-body`}
                >
                    <header className="alert-modal-head">
                        <span className="alert-modal-icon">{icon}</span>
                        <h2 id={`alert-modal-${name}-title`} className="alert-modal-title">{title}</h2>
                        {!isTV && (
                            <DialogButton focusKey={`alert-modal-${name}-x`} variant="icon" aria-label={t('alerts.actions.close')} onClick={onClose}>
                                <XMarkIcon aria-hidden="true" />
                            </DialogButton>
                        )}
                    </header>
                    <div ref={bodyRef} id={`alert-modal-${name}-body`} className="alert-modal-body">{children}</div>
                    <footer className="alert-modal-foot">{footer}</footer>
                </section>
            </FocusContext.Provider>
        </div>
    );
}
