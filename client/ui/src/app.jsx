import { LocationProvider, ErrorBoundary, Router, Route } from 'preact-iso';
import Home from './pages/Home.jsx';
import Header from './components/Header.jsx';
import { GlobalStateContext } from './components/ClientContext.jsx';
import { useEffect, useState, useContext } from 'react';
import LiveBackground from './components/LiveBackground.jsx';
import ProblemDialog from './components/alerts/ProblemDialog.jsx';
import SigningDialog from './components/alerts/SigningDialog.jsx';
import ToastStack from './components/alerts/ToastStack.jsx';
import { isTV, toProblem } from './components/alerts/problems.js';
import Client, { getServiceUrl } from './components/WebSocketClient.js';
import InstallFromGitHub from './pages/InstallFromGitHub.jsx';
import InstallFromUSB from './pages/InstallFromUSB.jsx';
import Marketplace from './pages/Marketplace.jsx';
import About from './pages/About.jsx';
import './components/i18n.js';
import Desktop from './pages/Desktop.jsx';
import SetupGuide from './pages/SetupGuide.jsx';
import MyApps from './pages/MyApps.jsx';
import Tools from './pages/Tools.jsx';
import QueuePanel from './components/tools/QueuePanel.jsx';
import UpdateDialog from './components/tools/UpdateDialog.jsx';
import AppWatch from './components/tools/AppWatch.jsx';
import ConnectionCheck from './components/tools/ConnectionCheck.jsx';
import { OpenedList } from './components/market/OpenList.jsx';
import DropZone from './components/DropZone.jsx';
import Intro, { shouldPlayIntro } from './components/Intro.jsx';

export default function App() {
  const [headerHeight, setHeaderHeight] = useState(0);
  // 'playing', 'leaving' while the page appears underneath, then null.
  const [intro, setIntro] = useState(() => shouldPlayIntro() ? 'playing' : null);
  const context = useContext(GlobalStateContext);
  window.dispatch = context.dispatch;
  window.state = context.state;

  useEffect(() => {
    const updateHeaderHeight = () => setHeaderHeight(document.querySelector('[data-app-header]')?.getBoundingClientRect().height || 0);
    updateHeaderHeight();
    window.addEventListener('resize', updateHeaderHeight);
    return () => window.removeEventListener('resize', updateHeaderHeight);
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
        <LiveBackground />
        <Header />
        <ToastStack />
        {!isTV && <QueuePanel />}
        <SigningDialog />
        <ProblemDialog />
        {!isTV && <UpdateDialog isBlocked={!!intro} />}
        {!isTV && <OpenedList isBlocked={!!intro} />}
        {!isTV && <ConnectionCheck />}
        {!isTV && <AppWatch />}
        {!isTV && <DropZone />}
        {intro && <Intro onLeave={() => setIntro('leaving')} onDone={() => setIntro(null)} />}
        <div className={`relative z-[1] text-white overflow-hidden ${intro === 'leaving' ? 'intro-reveal' : ''}`} style={{ height: `calc(100vh - ${headerHeight}px)` }}>
          <Router>
            <Route component={Home} path="/ui/dist/index.html" />
            <Route component={Desktop} path="/ui/dist/index.html/desktop" />
            <Route component={SetupGuide} path="/ui/dist/index.html/guide" />
            <Route component={InstallFromGitHub} path="/ui/dist/index.html/install-from-gh" />
            <Route component={InstallFromUSB} path="/ui/dist/index.html/install-from-usb" />
            <Route component={Marketplace} path="/ui/dist/index.html/marketplace" />
            <Route component={MyApps} path="/ui/dist/index.html/my-apps" />
            <Route component={Tools} path="/ui/dist/index.html/tools" />
            <Route component={About} path="/ui/dist/index.html/about" />
          </Router>
        </div>
      </LocationProvider>
    </ErrorBoundary>
  );
}

function startService(context) {
  const setClient = () => context.dispatch({ type: 'SET_CLIENT', payload: new Client(context) });

  // On a computer nothing here can start the service, so the client just keeps trying to reach it.
  if (!isTV) {
    setClient();
    return;
  }

  const testWS = new WebSocket(getServiceUrl());

  testWS.onopen = () => {
    testWS.close();
    context.dispatch({
      type: 'SET_STATE',
      payload: 'service.alreadyRunning'
    });
    setClient();
  };

  testWS.onerror = () => launchTvService(context);
}

function launchTvService(context) {
  const onFailure = (e) => context.dispatch({
    type: 'SHOW_PROBLEM',
    payload: toProblem({ code: 'SERVICE_OFFLINE', detail: e.message })
  });

  try {
    const pkgId = tizen.application.getCurrentApplication().appInfo.packageId;

    tizen.application.launchAppControl(
      new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
      pkgId + ".InstallerService",
      function () {
        context.dispatch({
          type: 'SET_STATE',
          payload: 'service.started'
        });

        window.location.reload();
      },
      onFailure
    );
  } catch (e) {
    onFailure(e);
  }
}
