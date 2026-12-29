import { useContext } from 'preact/hooks';
import { GlobalStateContext } from '../ClientContext.jsx';
import { Events } from '../WebSocketClient.js';
import { isPhone, isTV } from './problems.js';
import { browserName, issueUrl } from './report.js';

/**
 * The properties of a link that opens a new issue with the TV, the system and the latest events already in it.
 * @param {object} [issue] What is known about the problem: { title, problem, details }.
 */
export function useReport(issue = {}) {
    const { state } = useContext(GlobalStateContext);
    const { appInfo, connection, savedTvs, serviceConnected } = state.sharedData;
    const tv = savedTvs.filter(item => item.ip === connection.ip)[0] || savedTvs[0];
    const tizen = tv && tv.tizen;
    // What the page knows itself, for when the service does not answer.
    const known = {
        system: [browserName(), appInfo && appInfo.version && `version ${appInfo.version}`].filter(Boolean).join(', '),
        tv: tv ? [tv.model && `Samsung ${tv.model}`, tizen && `Tizen ${tizen}`].filter(Boolean).join(', ') : ''
    };

    function onClick(event) {
        if (isTV || isPhone || !serviceConnected || event.ctrlKey || event.metaKey || event.shiftKey) return;
        // Browsers only allow a new tab right after the click, so it opens first and gets its address afterwards.
        const page = window.open('', '_blank');
        if (!page) return;
        event.preventDefault();
        page.opener = null;
        state.client.ask(Events.Diagnostics, { action: 'report' }, 6000).then(({ report }) => {
            page.location.replace(issueUrl({ ...known, ...issue, ...(report || {}), details: [...(issue.details || []), ...(report ? report.details : []), `Browser: ${browserName()}`] }));
        });
    }

    return { href: issueUrl({ ...known, ...issue }), target: '_blank', rel: 'noopener noreferrer', onClick };
}
