import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useEffect } from 'react';
import { ArrowRightIcon, ArrowPathIcon } from '@heroicons/react/16/solid';
import { isTv } from './useInstaller.js';
import '../styles/dashboard.css';

function classNames(...classes) {
    return classes.filter(Boolean).join(' ');
}

export function GitHubMark({ className }) {
    return (
        <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
        </svg>
    );
}

// Button that also takes D-pad focus on the TV, where Enter clicks the element with the `focus` class (see main.jsx).
export function FocusButton({ className, disabled, focusKey, onClick, children, ...props }) {
    const { ref, focused } = useFocusable({ focusable: isTv, focusKey });
    const highlighted = isTv && focused;

    useEffect(() => {
        if (highlighted) {
            ref.current.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
                inline: 'center',
            });
        }
    }, [highlighted, ref]);

    // aria-disabled instead of disabled: a button that locks itself on click must not drop the focus.
    return (
        <button
            type="button"
            {...props}
            ref={ref}
            aria-disabled={disabled ? 'true' : undefined}
            className={classNames(className, disabled && 'is-disabled', highlighted && 'focus')}
            onClick={(event) => {
                if (disabled) event.preventDefault();
                else if (onClick) onClick(event);
            }}
        >
            {children}
        </button>
    );
}

export default function Item({ id, icon, badge, title, description, error, action, tone, busy, busyLabel, disabled, dragging, className, ...props }) {
    return (
        <FocusButton
            {...props}
            focusKey={`dash-card-${id}`}
            disabled={disabled}
            aria-labelledby={`dash-card-${id}-title`}
            aria-describedby={`dash-card-${id}-text`}
            className={classNames('dash-card', tone && `dash-card-${tone}`, busy && 'is-busy', dragging && 'is-dragging', className)}
        >
            <span className="dash-card-body">
                <span className="dash-card-head">
                    <span className="dash-card-icon">{icon}</span>
                    {badge && <span className="dash-card-badge">{badge}</span>}
                </span>
                <span className="dash-card-copy">
                    <span id={`dash-card-${id}-title`} className="dash-card-title">{title}</span>
                    <span id={`dash-card-${id}-text`} className={classNames('dash-card-text', error && 'is-error')} role={error ? 'alert' : undefined}>{error || description}</span>
                </span>
                <span className="dash-card-action">
                    {busy && <ArrowPathIcon className="dash-spinner" />}
                    <span>{busy ? busyLabel : action}</span>
                    {!busy && <ArrowRightIcon className="dash-card-arrow" />}
                </span>
            </span>
        </FocusButton>
    );
}
