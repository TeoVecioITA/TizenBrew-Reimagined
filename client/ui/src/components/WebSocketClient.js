import i18next from 'i18next';

const Events = {
    InstallPackage: 1,
    NavigateDirectory: 2,
    Error: 3,
    InstallationStatus: 4,
    DeleteConfiguration: 5,
    ConnectToTV: 6,
    InstallFile: 7,
    ConnectionStatus: 8
};

class Client {
    constructor(context) {
        this.context = context;
        this.retryDelay = 1000;
        this.closed = false;
        this.lastConnectionNotice = null;
        this.connect();
    }

    notify(message, type = 'info', persistent = false) {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        this.context.dispatch({ type: 'ADD_NOTIFICATION', payload: { id, message, type, timestamp: new Date().toISOString(), persistent } });
        if (!persistent) setTimeout(() => this.context.dispatch({ type: 'REMOVE_NOTIFICATION', payload: id }), 5000);
    }

    connect() {
        if (this.closed) return;
        const socket = new WebSocket('ws://localhost:8091');
        this.socket = socket;
        socket.onopen = () => {
            this.retryDelay = 1000;
            this.context.dispatch({ type: 'SET_SERVICE_CONNECTED', payload: true });
        };
        socket.onmessage = this.onMessage.bind(this);
        socket.onerror = () => {};
        socket.onclose = () => {
            this.context.dispatch({ type: 'SET_SERVICE_CONNECTED', payload: false });
            this.context.dispatch({ type: 'SET_CONNECTION', payload: { status: 'DISCONNECTED', ip: null, attempt: 0 } });
            if (!this.closed) {
                const delay = this.retryDelay;
                this.retryDelay = Math.min(this.retryDelay * 2, 15000);
                setTimeout(() => this.connect(), delay);
            }
        };
    }

    onOpen() {
    }

    onMessage(event) {
        let data;
        try { data = JSON.parse(event.data); }
        catch (error) {
            this.context.dispatch({ type: 'SET_ERROR', payload: { message: 'Received an invalid message from the installer service.', disappear: false } });
            return;
        }
        const { type, payload } = data;

        switch (type) {
            case Events.InstallPackage: {
                // Handle package installation statuses
                const requiresResigning = payload.response === 2;
                if (requiresResigning) {
                    this.context.dispatch({
                        type: 'SET_QR_CODE',
                        payload: true
                    });
                } else if (payload.response === 0) {
                    const installFailedLine = payload.result.split('\n').find(line => line.includes('install failed'));
                    if (installFailedLine) {
                        this.context.dispatch({
                            type: 'SET_ERROR',
                            payload: {
                                message: i18next.t('installStatus.installFailed', { line: installFailedLine }),
                                disappear: false
                            }
                        });

                        if (installFailedLine.includes('Check certificate error')) {
                            this.send({
                                type: Events.DeleteConfiguration
                            });
                        }
                    }
                } else {
                    this.context.dispatch({
                        type: 'SET_QR_CODE',
                        payload: false
                    });
                }
                break;
            }

            case Events.NavigateDirectory: {
                // Handle directory navigation
                this.context.dispatch({
                    type: 'SET_DIRECTORY',
                    payload: payload
                });
                break;
            }

            case Events.Error: {
                // Handle errors
                this.context.dispatch({
                    type: 'SET_ERROR',
                    payload: {
                        message: i18next.t(payload),
                        disappear: false
                    }
                });
                this.notify(i18next.t(payload), 'error', true);
                break;
            }

            case Events.InstallationStatus: {
                // Handle installation status updates
                this.context.dispatch({
                    type: 'SET_STATE',
                    payload: payload
                });
                this.notify(i18next.t(payload), payload === 'installStatus.failed' ? 'error' : payload === 'installStatus.installed' ? 'success' : 'info', payload === 'installStatus.failed');
                break;
            }

            case Events.ConnectToTV: {
                // Handle connection to the TV
                this.context.dispatch({
                    type: 'SET_CONNECTED_TO_TV',
                    payload: payload.success
                });
                
                if (!payload.success) {
                    this.context.dispatch({
                        type: 'SET_ERROR',
                        payload: {
                            message: payload.error,
                            disappear: false
                        }
                    });
                }
                break;
            }
            case Events.ConnectionStatus: {
                this.context.dispatch({ type: 'SET_CONNECTION', payload });
                const signature = `${payload.status}:${payload.attempt || 0}`;
                if (signature !== this.lastConnectionNotice) {
                    this.lastConnectionNotice = signature;
                    const kind = payload.status === 'CONNECTED' ? 'success' : ['ERROR', 'DISCONNECTED'].includes(payload.status) ? 'warning' : 'info';
                    this.notify(i18next.t(`connection.${payload.status}`, payload.status), kind, payload.status === 'ERROR');
                }
                break;
            }
        }
    }

    send(data) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            this.context.dispatch({ type: 'SET_ERROR', payload: { message: 'The installer service is reconnecting. Please try again in a moment.', disappear: false } });
            return false;
        }
        this.socket.send(JSON.stringify(data));
        return true;
    }
}

export { Events };
export default Client;
