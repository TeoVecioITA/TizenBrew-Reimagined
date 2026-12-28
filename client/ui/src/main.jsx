import { render } from 'preact'
import './index.css'
import App from './app.jsx'
import { GlobalStateProvider } from './components/ClientContext.jsx'
import { init, setFocus } from '@noriginmedia/norigin-spatial-navigation';

const isTv = typeof tizen !== 'undefined';

// Without this the library cancels Enter and the arrow keys for the whole page, which breaks buttons and text fields on a computer.
init({ shouldUseNativeEvents: !isTv });

window.addEventListener('keydown', (e) => {
    if (e.keyCode === 13) {
        // On a computer the browser already clicks the focused button.
        if (!isTv && document.activeElement && document.activeElement !== document.body) return;
        document.querySelector('.focus')?.click();
    } else if (e.keyCode === 10009) {
        if (location.pathname !== '/tizenbrew-ui/dist/index.html') {
            history.back();
            setFocus('sn:focusable-item-1');
        } else {
            tizen.application.getCurrentApplication().exit();
        }
    }
});

render(<GlobalStateProvider><App /></GlobalStateProvider>, document.getElementById('app'));