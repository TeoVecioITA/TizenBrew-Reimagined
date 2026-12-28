import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { useTranslation } from 'react-i18next';
import { XMarkIcon } from '@heroicons/react/24/solid';
import { GlobalStateContext } from '../ClientContext.jsx';
import ActivityProgress from './ActivityProgress.jsx';
import AlertIcon from './AlertIcon.jsx';
import { isTV, notificationText } from './problems.js';
import '../../styles/alerts.css';

const DURATION = { info: 5000, success: 6000, warning: 8000, error: 8000 };
const DURATION_WITH_ACTION = 15000;
const MIN_REMAINING = 1500;
const actionPaths = { openGuide: '/ui/dist/index.html/guide', openTools: '/ui/dist/index.html/tools' };

export default function ToastStack() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { activity, notifications } = state.sharedData;

    return (
        <div className={`alert-toasts ${isTV ? 'is-tv' : ''}`} role="status" aria-live="polite" aria-atomic="false">
            {notifications.filter(item => item.toast).map(item => (
                <Toast key={item.id} item={item} onDismiss={() => dispatch({ type: 'REMOVE_NOTIFICATION', payload: item.id })} />
            ))}
            {activity && (
                <div key="activity" className="alert-toast alert-tone-info">
                    <ActivityProgress activity={activity} />
                </div>
            )}
        </div>
    );
}

function Toast({ item, onDismiss }) {
    const { t } = useTranslation();
    const loc = useLocation();
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [pageHidden, setPageHidden] = useState(document.hidden);
    const paused = hovered || focused || pageHidden;
    const duration = item.action ? DURATION_WITH_ACTION : DURATION[item.type] || DURATION.info;
    const remaining = useRef(duration);
    const dismiss = useRef(onDismiss);
    dismiss.current = onDismiss;

    useEffect(() => {
        const update = () => setPageHidden(document.hidden);
        document.addEventListener('visibilitychange', update);
        return () => document.removeEventListener('visibilitychange', update);
    }, []);

    // Must stay above the timer effect: an updated notice starts its time again.
    useEffect(() => { remaining.current = duration; }, [item.timestamp]);

    useEffect(() => {
        if (paused) return;
        const startedAt = Date.now();
        const timer = setTimeout(() => dismiss.current(), remaining.current);
        return () => {
            clearTimeout(timer);
            remaining.current = Math.max(MIN_REMAINING, remaining.current - (Date.now() - startedAt));
        };
    }, [paused, item.timestamp]);

    return (
        <div
            className={`alert-toast alert-tone-${item.type}`}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocusIn={() => setFocused(true)}
            onFocusOut={() => setFocused(false)}
        >
            <span className="alert-toast-icon"><AlertIcon name={item.type} /></span>
            <div className="alert-toast-copy">
                <p>{notificationText(t, item)}</p>
                {actionPaths[item.action] && (
                    <button
                        type="button"
                        className="alert-btn alert-btn-small"
                        onClick={() => {
                            onDismiss();
                            loc.route(actionPaths[item.action]);
                        }}
                    >
                        {t(`alerts.actions.${item.action}`)}
                    </button>
                )}
            </div>
            <button type="button" className="alert-btn alert-btn-icon" aria-label={t('notifications.dismiss')} onClick={onDismiss}>
                <XMarkIcon aria-hidden="true" />
            </button>
        </div>
    );
}
