import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { FocusContext, setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useTranslation } from 'react-i18next';
import { BellIcon, ChevronRightIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { GlobalStateContext } from '../ClientContext.jsx';
import ActivityProgress from './ActivityProgress.jsx';
import AlertIcon from './AlertIcon.jsx';
import { isTV, notificationText } from './problems.js';
import '../../styles/alerts.css';

const BELL_KEY = 'alert-bell';
const PANEL_KEY = 'alert-panel';

// On the TV the global Enter handler in main.jsx clicks the element with the "focus" class.
function PanelButton({ focusKey, className, children, ...props }) {
    const { ref, focused } = useFocusable({ focusKey, focusable: isTV });

    useEffect(() => {
        if (isTV && focused && ref.current.scrollIntoView) ref.current.scrollIntoView(false);
    }, [focused]);

    return (
        <button {...props} ref={ref} type="button" className={`${className} ${focused ? 'focus' : ''}`}>
            {children}
        </button>
    );
}

export default function NotificationCenter() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const { notifications, activity } = state.sharedData;
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const bell = useFocusable({ focusKey: BELL_KEY, focusable: isTV });
    const unread = notifications.filter(item => !item.read).length;

    function close(returnFocus) {
        setOpen(false);
        if (!returnFocus) return;
        if (isTV) setFocus(BELL_KEY);
        else bell.ref.current.focus();
    }

    useEffect(() => {
        if (open && unread) dispatch({ type: 'READ_NOTIFICATIONS' });
    }, [open, unread]);

    useEffect(() => {
        if (!open) return;

        function onPointerDown(event) {
            if (!rootRef.current.contains(event.target)) close(false);
        }

        // Capture phase: on the TV the Back key would otherwise leave the page or the app.
        function onKeyDown(event) {
            if (event.keyCode !== 27 && event.keyCode !== 10009) return;
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }

        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open]);

    return (
        <div ref={rootRef} className={`alert-center ${isTV ? 'is-tv' : ''}`}>
            <button
                ref={bell.ref}
                type="button"
                className={`alert-bell ${bell.focused ? 'focus' : ''}`}
                aria-label={unread ? t('alerts.openWithUnread', { unread }) : t('notifications.open')}
                aria-expanded={open}
                aria-haspopup="dialog"
                onClick={() => open ? close(true) : setOpen(true)}
            >
                <BellIcon aria-hidden="true" />
                {unread > 0 && <span className="alert-bell-badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
            </button>
            {open && (
                <Panel
                    notifications={notifications}
                    activity={activity}
                    onClose={() => close(true)}
                    onClear={() => dispatch({ type: 'CLEAR_NOTIFICATIONS' })}
                    onOpenProblem={(problem) => {
                        close(true);
                        dispatch({ type: 'OPEN_PROBLEM', payload: problem });
                    }}
                />
            )}
        </div>
    );
}

function Panel({ notifications, activity, onClose, onClear, onOpenProblem }) {
    const { t, i18n } = useTranslation();
    const { ref, focusKey, focusSelf } = useFocusable({ focusKey: PANEL_KEY, isFocusBoundary: true, saveLastFocusedChild: false, preferredChildFocusKey: 'alert-panel-close' });

    useEffect(() => {
        if (isTV) focusSelf();
        else ref.current.focus();
    }, []);

    function formatTime(timestamp) {
        const date = new Date(timestamp);
        const isToday = date.toDateString() === new Date().toDateString();
        const time = date.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
        return isToday ? time : `${date.toLocaleDateString(i18n.language)} ${time}`;
    }

    return (
        <FocusContext.Provider value={focusKey}>
            <section ref={ref} className="alert-panel" role="dialog" aria-label={t('notifications.title')} tabIndex={-1}>
                <header className="alert-panel-head">
                    <h2>{t('notifications.title')}</h2>
                    <PanelButton focusKey="alert-panel-close" className="alert-btn alert-btn-icon" aria-label={t('notifications.close')} onClick={onClose}>
                        <XMarkIcon aria-hidden="true" />
                    </PanelButton>
                </header>

                <div className="alert-panel-list">
                    {activity && (
                        <>
                            <h3 className="alert-panel-group">{t('alerts.inProgress')}</h3>
                            <div className="alert-panel-activity"><ActivityProgress activity={activity} /></div>
                        </>
                    )}
                    {notifications.length > 0 && <h3 className="alert-panel-group">{t('alerts.history')}</h3>}
                    {notifications.slice().reverse().map(item => (
                        <Entry key={item.id} item={item} time={formatTime(item.timestamp)} onOpenProblem={onOpenProblem} />
                    ))}
                    {!notifications.length && !activity && (
                        <p className="alert-panel-empty">{t('notifications.empty')}</p>
                    )}
                </div>

                {notifications.length > 0 && (
                    <footer className="alert-panel-foot">
                        <PanelButton
                            focusKey="alert-panel-clear"
                            className="alert-btn alert-btn-small"
                            onClick={() => {
                                onClear();
                                // The button disappears together with the list.
                                if (isTV) setFocus('alert-panel-close');
                                else ref.current.focus();
                            }}
                        >
                            <TrashIcon aria-hidden="true" />
                            <span>{t('alerts.clearAll')}</span>
                        </PanelButton>
                    </footer>
                )}
            </section>
        </FocusContext.Provider>
    );
}

function Entry({ item, time, onOpenProblem }) {
    const { t } = useTranslation();
    const content = (
        <>
            <span className="alert-entry-icon"><AlertIcon name={item.type} /></span>
            <span className="alert-entry-copy">
                <span className="alert-entry-title">{notificationText(t, item)}</span>
                <span className="alert-entry-meta">
                    {time}
                    {item.count > 1 && ` · ${t('alerts.repeated', { times: item.count })}`}
                    {item.problem && ` · ${t('alerts.showSolution')}`}
                </span>
            </span>
        </>
    );

    if (!item.problem) return <div className={`alert-entry alert-tone-${item.type}`}>{content}</div>;
    return (
        <PanelButton focusKey={`alert-entry-${item.id}`} className={`alert-entry is-link alert-tone-${item.type}`} onClick={() => onOpenProblem(item.problem)}>
            {content}
            <ChevronRightIcon aria-hidden="true" className="alert-entry-arrow" />
        </PanelButton>
    );
}
