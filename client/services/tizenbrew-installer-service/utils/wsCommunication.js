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
    ConnectionStatus: 8,
    UninstallPackage: 9,
    JobState: 10,
    MarketCatalog: 11,
    DiscoverTVs: 12,
    CertificateBackup: 13,
    MyApps: 14,
    RemoveApp: 15,
    InstallQueue: 16,
    FinalCheck: 17,
    SavedTVs: 18,
    Diagnostics: 19,
    AppInfo: 20,
    GameHost: 21,
    ConnectionCheck: 22,
    OpenedList: 23,
    AppPermissions: 24,
    AppLibrary: 25,
    AppVersions: 26,
    PhoneAccess: 27
};

module.exports = {
    Connection,
    Events
};
