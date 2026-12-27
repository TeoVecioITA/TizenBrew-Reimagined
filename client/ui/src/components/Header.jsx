import { HomeIcon, QuestionMarkCircleIcon, BellIcon, XMarkIcon } from '@heroicons/react/16/solid';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useEffect, useContext, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { GlobalStateContext } from './ClientContext.jsx';
import TBLogo from '../assets/tizenbrew.svg';
import { useTranslation } from 'react-i18next';

function Button({ children, route, focus, focusKey }) {
    const { ref, focusSelf, focused } = useFocusable();
    const location = useLocation();

    if (focus) {
        useEffect(() => {
            focusSelf();
        }, []);
    }
    return (
        <button
            ref={ref}
            focusKey={focus ? 'sn:focusable-item-1' : focusKey}
            className={`flex items-center justify-center p-2 rounded-full bg-slate-800 hover:bg-slate-600 text-slate-100 ${focused ? 'focus' : ''}`}
            onClick={() => location.route(`/ui/dist/index.html${route}`)}
        >
            {children}
        </button>
    );
}
export default function Header() {
    const { state, dispatch } = useContext(GlobalStateContext);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const { t, i18n } = useTranslation();
    const connection = state?.sharedData?.connection || { status: 'DISCONNECTED' };
    const statusColor = {
        CONNECTED: 'bg-emerald-500',
        CONNECTING: 'bg-sky-400 animate-pulse',
        RECONNECTING: 'bg-amber-400 animate-pulse',
        UNSTABLE: 'bg-amber-400',
        ERROR: 'bg-rose-500',
        DISCONNECTED: 'bg-rose-500'
    }[connection.status] || 'bg-slate-400';
    const operationState = state?.sharedData?.state;
    const operationInProgress = ['installStatus.fetching', 'installStatus.resigning', 'installStatus.parsing', 'installStatus.installing'].includes(operationState);

    return (
        <header data-app-header className="inset-x-0 top-0 bg-slate-900 border-b border-slate-700 h-[8vh] min-h-[58px]">
            <nav aria-label={t('app.globalNavigation')} className="flex items-center justify-between px-4 lg:px-8 h-full gap-3">
                <div className="flex lg:flex-1">
                    <a href="#" className="-m-1.5 p-1.5">
                        <img
                            src={TBLogo}
                            className="h-[7vh] min-h-[42px] w-auto"
                            alt="TizenBrew"
                        />
                    </a>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100" role="status" aria-live="polite">
                        <span className={`h-2.5 w-2.5 rounded-full ${statusColor}`} />
                        <span className="font-semibold">{t(`connection.${connection.status}`, connection.status)}</span>
                        {connection.ip && <span className="hidden text-slate-400 sm:inline">{connection.ip}</span>}
                        {connection.status === 'RECONNECTING' && <span className="text-amber-200">{t('connection.attempt', { count: connection.attempt })}</span>}
                    </div>
                    <div className="hidden rounded-full bg-slate-800 px-3 py-2 text-sm text-slate-300 md:block">
                        <span className="flex items-center gap-2">
                            {operationInProgress && <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />}
                            {t(operationState || 'service.waiting')}
                        </span>
                    </div>
                    <div className="relative">
                        <button
                            type="button"
                            aria-label={t('notifications.open')}
                            aria-expanded={notificationsOpen}
                            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-slate-100 hover:bg-slate-700"
                            onClick={() => setNotificationsOpen(!notificationsOpen)}
                        >
                            <BellIcon className="h-5 w-5" />
                            {!!state?.sharedData?.notifications?.length && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-cyan-500 px-1 text-xs font-bold text-slate-950">{state.sharedData.notifications.length}</span>}
                        </button>
                        {notificationsOpen && (
                            <section className="absolute right-0 top-12 z-40 w-[min(90vw,24rem)] rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl" aria-label={t('notifications.title')}>
                                <div className="mb-2 flex items-center justify-between px-1">
                                    <h2 className="font-semibold text-white">{t('notifications.title')}</h2>
                                    <button className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white" onClick={() => setNotificationsOpen(false)} aria-label={t('notifications.close')}><XMarkIcon className="h-5 w-5" /></button>
                                </div>
                                <div className="max-h-72 space-y-2 overflow-auto">
                                    {state?.sharedData?.notifications?.length ? [...state.sharedData.notifications].reverse().map(item => (
                                        <button key={item.id} className="flex w-full items-start justify-between gap-3 rounded-xl bg-slate-800 p-3 text-left hover:bg-slate-700" onClick={() => dispatch({ type: 'REMOVE_NOTIFICATION', payload: item.id })}>
                                            <span className="text-sm text-slate-100">{item.message}<span className="mt-1 block text-xs text-slate-400">{new Date(item.timestamp).toLocaleTimeString()}</span></span>
                                            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.type === 'error' ? 'bg-rose-500' : item.type === 'warning' ? 'bg-amber-400' : item.type === 'success' ? 'bg-emerald-500' : 'bg-sky-400'}`} />
                                        </button>
                                    )) : <p className="p-3 text-sm text-slate-400">{t('notifications.empty')}</p>}
                                </div>
                            </section>
                        )}
                    </div>
                </div>
                <div className="flex lg:flex-1 lg:justify-end lg:gap-x-2">
                    <label className="sr-only" htmlFor="app-language">{t('language.label')}</label>
                    <select id="app-language" className="rounded-full border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100" value={(i18n.resolvedLanguage || 'en').split('-')[0]} onChange={(event) => { const language = event.currentTarget.value; try { localStorage.setItem('tizenbrew-language', language); } catch (_) {} i18n.changeLanguage(language); }}>
                        <option value="en">English</option><option value="fr">Français</option><option value="it">Italiano</option><option value="nl">Nederlands</option><option value="sr">Srpski</option><option value="tr">Türkçe</option><option value="vi">Tiếng Việt</option>
                    </select>
                    <Button route="/" focus={true} focusKey="sn:focusable-item-1">
                        <HomeIcon className="h-6 w-6" />
                    </Button>
                    <Button route="/about">
                        <QuestionMarkCircleIcon className="h-6 w-6" />
                    </Button>
                </div>
            </nav>
        </header>
    );
}
