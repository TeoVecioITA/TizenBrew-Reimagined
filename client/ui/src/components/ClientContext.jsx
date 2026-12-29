import { createContext } from 'preact';
import { useReducer } from 'preact/hooks';
import { createId, problemInfo, toProblem } from './alerts/problems.js';

const MAX_HISTORY = 40;
const MAX_TOASTS = 3;

const initialState = {
    sharedData: {
        state: null,
        directory: [],
        error: {
            message: null,
            disappear: false
        },
        problem: null,
        activity: null,
        job: null,
        installPending: false,
        qrCodeShow: false,
        certificateReady: null,
        connectedToTV: false,
        connection: { status: 'DISCONNECTED', ip: null, attempt: 0 },
        serviceConnected: false,
        discovery: null,
        savedTvs: [],
        addressChange: null,
        // The apps on the connected TV, once it told.
        myApps: null,
        library: { tvs: [], history: [], notes: {} },
        phone: null,
        connectionCheck: null,
        // A list of apps that waits for the user's choice: { name, apps }.
        openList: null,
        queue: { paused: null, items: [] },
        finalCheck: { active: false, state: null, ip: null },
        certificate: null,
        appInfo: null,
        market: { status: 'idle', data: null, error: null, tv: null },
        notifications: []
    },
    client: null
};

function isSameEvent(a, b) {
    if (a.type !== b.type || a.key !== b.key || a.message !== b.message) return false;
    if (a.problem || b.problem) {
        return !!a.problem && !!b.problem && a.problem.code === b.problem.code && a.problem.detail === b.problem.detail;
    }
    return JSON.stringify(a.args || {}) === JSON.stringify(b.args || {});
}

// The progress of an install takes one of the visible places.
function limitToasts(notifications, activity) {
    let free = activity ? MAX_TOASTS - 1 : MAX_TOASTS;
    return [...notifications].reverse().map(item => {
        if (!item.toast) return item;
        free -= 1;
        return free >= 0 ? item : { ...item, toast: false };
    }).reverse();
}

// `toast` only says whether the item is on screen now. Every item stays in the history until it is cleared.
function addNotification(sharedData, payload) {
    const item = {
        type: 'info',
        toast: true,
        read: false,
        count: 1,
        ...payload,
        id: payload.id || createId('notice'),
        timestamp: payload.timestamp || new Date().toISOString()
    };
    let notifications = sharedData.notifications;
    const existing = notifications.find(entry => entry.id === item.id);
    const last = notifications[notifications.length - 1];

    if (existing) {
        const sameType = existing.type === item.type;
        // A notice that was already dismissed must not come back at every retry.
        if (sameType && !existing.toast) item.toast = false;
        if (sameType) item.read = existing.read;
        notifications = notifications.filter(entry => entry !== existing);
    } else if (last && isSameEvent(last, item)) {
        item.count = (last.count || 1) + 1;
        notifications = notifications.slice(0, -1);
    }

    return {
        ...sharedData,
        notifications: limitToasts([...notifications, item].slice(-MAX_HISTORY), sharedData.activity)
    };
}

function showProblem(sharedData, problem, asToast) {
    const info = problemInfo(problem.code);
    const toast = asToast || !!info.toast;
    const next = addNotification(sharedData, { id: problem.noticeId, type: info.tone || 'error', problem, toast, timestamp: problem.timestamp });
    if (toast) return next;
    return { ...next, problem, qrCodeShow: false };
}

function setError(sharedData, payload) {
    const error = payload || { message: null, disappear: false };
    const next = { ...sharedData, error };
    if (!error.message && !error.code) return { ...next, problem: null };
    return showProblem(next, toProblem(error.code ? error : error.message, error.args), !!error.disappear);
}

function reducer(state, action) {
    const { sharedData } = state;
    const update = changes => ({ ...state, sharedData: { ...sharedData, ...changes } });

    switch (action.type) {
        case 'SET_SHARED_DATA':
            return { ...state, sharedData: action.payload };
        case 'SET_CLIENT':
            if (state.client) return state;
            return { ...state, client: action.payload };
        case 'SET_STATE':
            return update({ state: action.payload });
        case 'SET_ERROR':
            return { ...state, sharedData: setError(sharedData, action.payload) };
        case 'SHOW_PROBLEM':
            return { ...state, sharedData: showProblem(sharedData, action.payload) };
        case 'OPEN_PROBLEM':
            return update({ problem: action.payload });
        case 'CLOSE_PROBLEM':
            return update({ problem: null, error: { message: null, disappear: false } });
        case 'SET_ACTIVITY':
            return update({ activity: action.payload, notifications: limitToasts(sharedData.notifications, action.payload) });
        case 'SET_JOB':
            return update({ job: action.payload });
        case 'SET_INSTALL_PENDING':
            return sharedData.installPending === action.payload ? state : update({ installPending: action.payload });
        case 'SET_DIRECTORY':
            return update({ directory: action.payload });
        case 'SET_QR_CODE':
            return update({ qrCodeShow: action.payload });
        case 'SET_CERTIFICATE_READY':
            return update({ certificateReady: action.payload });
        case 'SET_CONNECTED_TO_TV':
            return update({ connectedToTV: action.payload });
        case 'SET_CONNECTION':
            return update({
                connection: action.payload,
                connectedToTV: action.payload.status === 'CONNECTED',
                // Another TV has other apps.
                myApps: action.payload.ip === sharedData.connection.ip ? sharedData.myApps : null
            });
        case 'SET_SERVICE_CONNECTED':
            return update({ serviceConnected: action.payload });
        case 'SET_DISCOVERY':
            return update({ discovery: action.payload });
        case 'SET_TOOLS':
            return update(action.payload);
        case 'SET_MARKET':
            return update({ market: { ...sharedData.market, ...action.payload } });
        case 'ADD_NOTIFICATION':
            return { ...state, sharedData: addNotification(sharedData, action.payload) };
        case 'REMOVE_NOTIFICATION':
            return update({ notifications: sharedData.notifications.map(item => item.id === action.payload ? { ...item, toast: false } : item) });
        case 'READ_NOTIFICATIONS':
            return update({ notifications: sharedData.notifications.map(item => item.read ? item : { ...item, read: true }) });
        case 'CLEAR_NOTIFICATIONS':
            return update({ notifications: [] });
        default:
            return state;
    }
}

export const GlobalStateContext = createContext();

export function GlobalStateProvider({ children }) {
    const [state, dispatch] = useReducer(reducer, initialState);

    return (
        <GlobalStateContext.Provider value={{ state, dispatch }}>
            {children}
        </GlobalStateContext.Provider>
    );
}
