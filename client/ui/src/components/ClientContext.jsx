import { createContext } from 'preact';
import { useReducer } from 'preact/hooks';

const initialState = {
    sharedData: {
        state: null,
        directory: [],
        error: {
            message: null,
            dissapear: false
        },
        qrCodeShow: false,
        connectedToTV: false,
        connection: { status: 'DISCONNECTED', ip: null, attempt: 0 },
        serviceConnected: false,
        notifications: []
    },
    client: null
};

function reducer(state, action) {
    switch (action.type) {
        case 'SET_SHARED_DATA':
            return { ...state, sharedData: action.payload };
        case 'SET_CLIENT':
            if (state.client) return state;
            return { ...state, client: action.payload };
        case 'SET_STATE':
            return { ...state, sharedData: { ...state.sharedData, state: action.payload } };
        case 'SET_ERROR':
            return { ...state, sharedData: { ...state.sharedData, error: action.payload } };
        case 'SET_DIRECTORY':
            return { ...state, sharedData: { ...state.sharedData, directory: action.payload } };
        case 'SET_QR_CODE':
            return { ...state, sharedData: { ...state.sharedData, qrCodeShow: action.payload } };
        case 'SET_CONNECTED_TO_TV':
            return { ...state, sharedData: { ...state.sharedData, connectedToTV: action.payload } };
        case 'SET_CONNECTION':
            return { ...state, sharedData: { ...state.sharedData, connection: action.payload, connectedToTV: action.payload.status === 'CONNECTED' } };
        case 'SET_SERVICE_CONNECTED':
            return { ...state, sharedData: { ...state.sharedData, serviceConnected: action.payload } };
        case 'ADD_NOTIFICATION':
            return { ...state, sharedData: { ...state.sharedData, notifications: [...state.sharedData.notifications.slice(-24), action.payload] } };
        case 'REMOVE_NOTIFICATION':
            return { ...state, sharedData: { ...state.sharedData, notifications: state.sharedData.notifications.filter(item => item.id !== action.payload) } };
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
