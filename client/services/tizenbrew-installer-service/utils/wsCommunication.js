class Connection {
    constructor(connection) {
        this.connection = connection;

    }

    send(data) {
        if (!this.connection || this.connection.readyState !== 1) return false;
        this.connection.send(JSON.stringify(data));
        return true;
    }

    Event(event, payload) {
        return {
            type: event,
            payload: payload
        };
    }
}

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

module.exports = {
    Connection,
    Events
};
