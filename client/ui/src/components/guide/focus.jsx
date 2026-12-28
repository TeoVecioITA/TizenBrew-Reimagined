import { useEffect } from 'react';
import { setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { isTv } from './steps.js';

let usingKeys = isTv;
if (typeof window !== 'undefined') {
    window.addEventListener('keydown', () => { usingKeys = true; }, true);
    window.addEventListener('mousedown', () => { usingKeys = false; }, true);
}

function prefersStillness() {
    return isTv || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function scrollGuideTo(node, alignTop, instant) {
    const scroller = node && node.closest('.guide-page');
    if (!scroller) return;
    const margin = 24;
    const view = scroller.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    let delta = 0;
    if (alignTop || rect.top < view.top + margin || rect.height > view.height - margin * 2) delta = rect.top - view.top - margin;
    else if (rect.bottom > view.bottom - margin) delta = rect.bottom - view.bottom + margin;
    if (!delta) return;
    const top = scroller.scrollTop + delta;
    // Element.scrollTo does not exist on the TV's Chrome 47.
    if (scroller.scrollTo && !instant && !prefersStillness()) scroller.scrollTo({ top, behavior: 'smooth' });
    else scroller.scrollTop = top;
}

/**
 * Up and down follow the reading order. The library's nearest-neighbour search skips short buttons
 * that sit between two full-width blocks. The step list is a separate column, reached with left.
 */
function moveInReadingOrder(node, direction) {
    if (direction !== 'up' && direction !== 'down') return true;
    const sidebarIsBeside = window.innerWidth > 860;
    const column = item => (sidebarIsBeside ? item.closest('.guide-sidebar') : null);
    const stops = [].filter.call(
        node.closest('.guide-page').querySelectorAll('[data-guide-stop]'),
        item => column(item) === column(node)
    );
    const target = stops[stops.indexOf(node) + (direction === 'down' ? 1 : -1)];
    if (!target) return true;
    setFocus(target.getAttribute('data-guide-stop'));
    return false;
}

/**
 * Keeps D-pad focus and DOM focus on the same element. The app cancels the native Enter key and
 * clicks whatever has the `focus` class instead, so a tabbed-to button would otherwise not react.
 */
export function useGuideFocus({ focusKey, domFocus = true } = {}) {
    const { ref, focused, focusSelf, focusKey: ownKey } = useFocusable({
        ...(focusKey ? { focusKey } : {}),
        onArrowPress: direction => moveInReadingOrder(ref.current, direction),
    });

    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        const active = document.activeElement;
        if (!focused) {
            if (active === node) node.blur();
            return;
        }
        if (active === node) return;
        if (domFocus) node.focus({ preventScroll: true });
        else if (active && active.closest && active.closest('.guide-page')) active.blur();
        if (usingKeys) scrollGuideTo(node.closest('.guide-card-heading') || node);
    }, [focused]);

    return { ref, stop: ownKey, focused, showFocus: focused && usingKeys, onFocus: () => { if (!focused) focusSelf(); } };
}

export function GuideButton({ as: Tag = 'button', focusKey, className = '', children, ...props }) {
    const { ref, stop, focused, showFocus, onFocus } = useGuideFocus({ focusKey });
    return (
        <Tag
            {...(Tag === 'button' ? { type: 'button' } : {})}
            {...props}
            ref={ref}
            data-guide-stop={stop}
            onFocus={onFocus}
            className={`${className} ${focused ? 'focus' : ''} ${focused && !showFocus ? 'guide-focus-quiet' : ''}`}
        >
            {children}
        </Tag>
    );
}

/** A block of text the arrow keys stop on, so it can be scrolled to and read without a pointer. */
export function ReadingStop({ as: Tag = 'div', focusKey, domFocus = false, className = '', children, ...props }) {
    const { ref, stop, showFocus, onFocus } = useGuideFocus({ focusKey, domFocus });
    return (
        <Tag
            {...props}
            {...(domFocus ? { tabIndex: -1, onFocus } : {})}
            ref={ref}
            data-guide-stop={stop}
            className={`guide-reading ${className} ${showFocus ? 'is-reading' : ''}`}
        >
            {children}
        </Tag>
    );
}

export function GuideLink({ href, className = '', children }) {
    // The TV app has no browser to hand the link to, so show the address instead.
    if (isTv) return <span className={className}>{children}: {href.replace('https://', '')}</span>;
    return <GuideButton as="a" href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</GuideButton>;
}
