import { LocationProvider, ErrorBoundary, Router, Route } from 'preact-iso';
import Home from './pages/Home.jsx';
import Header from './components/Header.jsx';
import { GlobalStateContext } from './components/ClientContext.jsx';
import { useEffect, useState, useContext } from 'react';
import Client from './components/WebSocketClient.js';
import InstallFromGitHub from './pages/InstallFromGitHub.jsx';
import InstallFromUSB from './pages/InstallFromUSB.jsx';
import About from './pages/About.jsx';
import i18n from './components/i18n.js';
import { ExclamationCircleIcon, XMarkIcon } from '@heroicons/react/16/solid';
import { useTranslation } from 'react-i18next';
import Desktop from './pages/Desktop.jsx';
import SetupGuide from './pages/SetupGuide.jsx';
import TBLogo from './assets/tizenbrew.svg';

export default function App() {
  const [headerHeight, setHeaderHeight] = useState(0);
  const [showIntro, setShowIntro] = useState(false);
  const context = useContext(GlobalStateContext);
  const { t } = useTranslation();
  window.dispatch = context.dispatch;
  window.state = context.state;

  useEffect(() => {
    if (context.state.sharedData.error.disappear) {
      setTimeout(() => {
        context.dispatch({
          type: 'SET_ERROR',
          payload: {
            message: null,
            disappear: false
          }
        });
      }, 5000);
    }
  }, [context.state.sharedData.error.disappear]);
  useEffect(() => {
    const updateHeaderHeight = () => setHeaderHeight(document.querySelector('[data-app-header]')?.getBoundingClientRect().height || 0);
    updateHeaderHeight();
    window.addEventListener('resize', updateHeaderHeight);
    return () => window.removeEventListener('resize', updateHeaderHeight);
  }, []);

  useEffect(() => {
    let hasPlayed = false;
    try { hasPlayed = sessionStorage.getItem('tizenbrew-intro-played') === '1'; } catch (_) { }
    if (hasPlayed) return;
    setShowIntro(true);
    try { sessionStorage.setItem('tizenbrew-intro-played', '1'); } catch (_) { }
    const timer = setTimeout(() => setShowIntro(false), 1800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!window.setClient) {
      startService(context);
      window.setClient = true;
    }
  }, []);


  return (
    <ErrorBoundary>
      <LocationProvider>
        <Header />
        <div className="fixed bottom-4 right-4 z-[90] flex w-[min(92vw,24rem)] flex-col gap-2" aria-live="polite">
          {[...(context.state.sharedData.notifications || [])].slice(-3).map(item => (
            <div key={item.id} className={`flex items-start gap-3 rounded-xl border p-3 shadow-xl backdrop-blur ${item.type === 'error' ? 'border-rose-500/40 bg-rose-950/95' : item.type === 'warning' ? 'border-amber-500/40 bg-amber-950/95' : item.type === 'success' ? 'border-emerald-500/40 bg-emerald-950/95' : 'border-sky-500/40 bg-slate-900/95'}`}>
              <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.type === 'error' ? 'bg-rose-400' : item.type === 'warning' ? 'bg-amber-400' : item.type === 'success' ? 'bg-emerald-400' : 'bg-sky-400'}`} />
              <span className="min-w-0 flex-1 text-sm text-slate-100">{item.message}<span className="mt-1 block text-xs text-slate-400">{new Date(item.timestamp).toLocaleTimeString()}</span></span>
              <button className="rounded px-1 text-slate-400 hover:text-white" aria-label={t('notifications.dismiss')} onClick={() => context.dispatch({ type: 'REMOVE_NOTIFICATION', payload: item.id })}>×</button>
            </div>
          ))}
        </div>
        {showIntro && (
          <div className="intro-overlay" role="status" aria-label={t('app.starting')}>
            <div className="intro-orbit intro-orbit-one" />
            <div className="intro-orbit intro-orbit-two" />
            <img className="intro-logo" src={TBLogo} alt="TizenBrew" />
            <p className="intro-caption">{t('intro.caption')}</p>
            <button className="intro-skip" onClick={() => setShowIntro(false)}>{t('intro.skip')}</button>
          </div>
        )}
        <div className="bg-slate-800 text-white overflow-hidden" style={{ height: `calc(100vh - ${headerHeight}px)` }}>
                <div className={`flex justify-center ${!context.state.sharedData.error.message ? 'hidden' : ''}`}>
            <div class="flex items-center gap-3 p-4 mb-4 text-sm text-red-800 rounded-lg bg-red-50 bg-slate-900 mt-8 w-[95vw] text-red-400" role="alert">
              <ExclamationCircleIcon className="h-[4vw] w-[2vw] mr-2" />
              <div className="min-w-0 flex-1">
                <span class="text-2xl">{t(context.state.sharedData.error.message, context.state.sharedData.error.args)}</span>
              </div>
              <button className="rounded-lg p-1 text-red-300 hover:bg-slate-800" aria-label={t('notifications.dismiss')} onClick={() => context.dispatch({ type: 'SET_ERROR', payload: { message: null, disappear: false } })}><XMarkIcon className="h-5 w-5" /></button>
            </div>
          </div>
          <Router>
            <Route component={Home} path="/ui/dist/index.html" />
            <Route component={Desktop} path="/ui/dist/index.html/desktop" />
            <Route component={SetupGuide} path="/ui/dist/index.html/guide" />
            <Route component={InstallFromGitHub} path="/ui/dist/index.html/install-from-gh" />
            <Route component={InstallFromUSB} path="/ui/dist/index.html/install-from-usb" />
            <Route component={About} path="/ui/dist/index.html/about" />
          </Router>
        </div>
      </LocationProvider>
    </ErrorBoundary>
  );
}


function startService(context) {
  const testWS = new WebSocket('ws://localhost:8091');

  testWS.onerror = () => {
    const pkgId = tizen.application.getCurrentApplication().appInfo.packageId;

    const serviceId = pkgId + ".InstallerService";

    tizen.application.launchAppControl(
      new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
      serviceId,
      function () {
        context.dispatch({
          type: 'SET_STATE',
          payload: 'service.started'
        });

        window.location.reload();
      },
      function (e) {
        alert(i18n.t('app.launchFailed', { message: e.message }));
      }
    );
  }

  testWS.onopen = () => {
    context.dispatch({
      type: 'SET_STATE',
      payload: 'service.alreadyRunning'
    });

    context.dispatch({
      type: 'SET_CLIENT',
      payload: new Client(context)
    });

  }
}
