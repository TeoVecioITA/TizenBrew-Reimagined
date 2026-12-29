import { appName, createId, isPhone, isTV, problemInfo, repoName, toProblem } from './alerts/problems.js';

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

// Shown when an app was chosen before a TV was connected.
const connectFirstNotice = 'connect-first';

const SERVICE_PORT = 8091;
const ANSWER_TIMEOUT = 15000;
const SHOWN_JOB_KEY = 'tizenbrew-last-shown-job';
const TOLD_VERSION_KEY = 'tizenbrew-told-version';
const UPDATED_KEY = 'tizenbrew-updated-to';
// After these the queue stops, so the user has to know at once.
const QUEUE_STOPPERS = ['TV_CONNECTION_LOST', 'TV_NOT_CONNECTED', 'NETWORK_OFFLINE', 'TV_STORAGE_FULL'];
const aboutOf = payload => payload && (payload.marketFile || payload.packageId) || null;
const isOpen = item => item.state === 'waiting' || item.state === 'running';

// Shared by all tabs, so opening another one does not repeat an old result.
function readShownJob() {
    try { return localStorage.getItem(SHOWN_JOB_KEY); } catch (_) { return null; }
}

function storeShownJob(id) {
    try {
        localStorage.setItem(SHOWN_JOB_KEY, String(id));
    } catch (_) { }
}

const PROGRESS = {
    'installStatus.preparing': 5,
    'installStatus.fetching': 25,
    'installStatus.resigning': 45,
    'installStatus.parsing': 60,
    'installStatus.uninstalling': 70,
    'installStatus.installing': 80,
    'installStatus.installed': 100,
    'installStatus.removed': 100
};

// The desktop page is served by the service itself, so it can follow whatever port that service uses.
// Packaged TV apps and the Vite dev server have another origin and need the fixed address.
function getServiceUrl() {
    const isServedByService = !isTV && !import.meta.env.DEV && /^https?:$/.test(location.protocol) && !!location.host;
    if (!isServedByService) return `ws://localhost:${SERVICE_PORT}`;
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
}

class Client {
    constructor(context) {
        this.context = context;
        this.retryDelay = 1000;
        this.retryTimer = null;
        this.closed = false;
        this.offlineNoticeId = null;
        this.connectionNoticeId = null;
        this.connectedNoticeId = null;
        this.connection = null;
        this.activity = null;
        // What the service last reported about its installs. Names and retries come from here and not from
        // the clicks, because the service can refuse those.
        this.job = null;
        this.jobRequest = null;
        // The app that a failed reinstall left missing from the TV: { packageId, repo, marketFile, label, problem }.
        this.removedApp = null;
        this.interruptedJob = null;
        this.requestJobId = null;
        this.hasJobSnapshot = false;
        this.shownJobId = null;
        this.isJobErrorNext = false;
        this.pendingRequest = null;
        this.answerTimer = null;
        // How many parts of the page show the search for TVs, and how to read the address used last.
        this.tvWatchers = 0;
        // Questions that were sent and not answered yet, by event type.
        this.questions = {};
        this.queue = null;
        this.finalCheck = null;
        this.readLastIp = null;
        this.connect();
    }

    dispatch(type, payload) {
        this.context.dispatch({ type, payload });
    }

    notify(notification) {
        this.dispatch('ADD_NOTIFICATION', notification);
    }

    showProblem(raw, options = {}) {
        const problem = toProblem(raw, {
            ip: this.connection?.ip || undefined,
            app: options.app,
            repo: options.repo
        });
        if (options.noticeId) problem.noticeId = options.noticeId;
        if (options.jobId) problem.jobId = options.jobId;
        if (options.silent) this.notify({ type: problemInfo(problem.code).tone || 'error', problem, toast: false });
        else this.dispatch('SHOW_PROBLEM', problem);
        return problem;
    }

    connect() {
        if (this.closed) return;
        const socket = new WebSocket(getServiceUrl());
        this.socket = socket;
        this.hasJobSnapshot = false;
        socket.onopen = () => {
            this.retryDelay = 1000;
            this.dispatch('SET_SERVICE_CONNECTED', true);
            if (this.tvWatchers) this.sendWatch();
            if (!isTV) {
                // Certificates stay with the computer.
                if (!isPhone) this.askCertificate({ action: 'status' });
                this.socket.send(JSON.stringify({ type: Events.AppInfo }));
                this.socket.send(JSON.stringify({ type: Events.AppLibrary, payload: {} }));
            }
            if (this.offlineNoticeId) {
                this.notify({ id: this.offlineNoticeId, type: 'success', key: 'alerts.serviceBack' });
                this.offlineNoticeId = null;
                this.dispatch('SET_STATE', null);
            }
        };
        socket.onmessage = this.onMessage.bind(this);
        socket.onerror = () => {};
        socket.onclose = () => this.onClose();
    }

    onClose() {
        this.connection = null;
        this.connectionNoticeId = null;
        this.isJobErrorNext = false;
        this.queue = null;
        Object.keys(this.questions).forEach(type => this.answer(type, { ok: false, error: { code: 'SERVICE_OFFLINE' } }, true));
        if (this.job?.running) this.interruptedJob = this.job;
        this.setPending(null);
        this.setJob(null);
        this.setActivity(null);
        this.dispatch('SET_SERVICE_CONNECTED', false);
        this.dispatch('SET_CONNECTION', { status: 'DISCONNECTED', ip: null, attempt: 0 });
        if (this.closed) return;
        if (this.isRestarting) {
            // The new version is on its way, so this is not a problem to report.
            this.retryTimer = setTimeout(() => this.connect(), 1000);
            return;
        }
        if (!this.offlineNoticeId) {
            this.offlineNoticeId = createId('service');
            this.dispatch('SET_STATE', 'service.offline');
            this.notify({
                id: this.offlineNoticeId,
                type: 'warning',
                key: 'alerts.serviceOffline',
                problem: toProblem('SERVICE_OFFLINE')
            });
        }
        this.retryTimer = setTimeout(() => this.connect(), this.retryDelay);
        this.retryDelay = Math.min(this.retryDelay * 2, 15000);
    }

    close() {
        this.closed = true;
        clearTimeout(this.retryTimer);
        clearTimeout(this.answerTimer);
        this.socket.close();
    }

    setActivity(activity) {
        if (!activity && !this.activity) return;
        this.activity = activity;
        this.dispatch('SET_ACTIVITY', activity);
    }

    onMessage(event) {
        let data;
        try { data = JSON.parse(event.data); }
        catch (error) {
            this.showProblem(`Invalid message from the installer service: ${error.message}`);
            return;
        }
        const { type, payload } = data;

        switch (type) {
            case Events.InstallPackage:
                this.onInstallResult(payload);
                break;

            case Events.NavigateDirectory:
                this.dispatch('SET_DIRECTORY', payload);
                break;

            case Events.DiscoverTVs:
                this.dispatch('SET_DISCOVERY', payload);
                break;

            case Events.SavedTVs:
                this.dispatch('SET_TOOLS', { savedTvs: payload.tvs, addressChange: payload.addressChange || null });
                break;

            case Events.InstallQueue:
                this.onQueue(payload);
                break;

            case Events.FinalCheck:
                this.finalCheck = payload;
                this.dispatch('SET_TOOLS', { finalCheck: payload });
                break;

            case Events.AppInfo:
                this.onAppInfo(payload);
                break;

            case Events.CertificateBackup:
                this.dispatch('SET_TOOLS', { certificate: payload.certificate });
                this.answer(type, payload);
                break;

            case Events.AppLibrary:
                this.dispatch('SET_TOOLS', { library: payload });
                break;

            case Events.PhoneAccess:
                this.dispatch('SET_TOOLS', { phone: payload });
                break;

            case Events.MyApps:
            case Events.Diagnostics:
            case Events.GameHost:
            case Events.ConnectionCheck:
            case Events.OpenedList:
            case Events.AppPermissions:
            case Events.AppVersions:
                this.answer(type, payload);
                break;

            case Events.MarketCatalog:
                // A failed update keeps the catalog that is already shown.
                this.dispatch('SET_MARKET', payload.error ? { status: 'error', error: payload.error } : { status: 'ready', data: payload, error: null });
                break;

            case Events.Error:
                this.onError(payload);
                break;

            case Events.JobState:
                this.onJobState(payload);
                break;

            case Events.InstallationStatus:
                this.onInstallationStatus(payload);
                break;

            case Events.ConnectToTV:
                this.dispatch('SET_CONNECTED_TO_TV', payload.success);
                if (!payload.success) {
                    this.setPending(null);
                    this.showProblem(payload.error || 'TV_NOT_CONNECTED');
                }
                break;

            case Events.ConnectionStatus:
                this.onConnectionStatus(payload);
                break;
        }
    }

    onInstallResult(payload) {
        if (payload.response === 0) {
            this.finishJob({ ok: true, notice: payload.notice });
            return;
        }
        this.setPending(null);
        if (payload.response === 2) {
            this.setActivity(null);
            this.dispatch('SET_STATE', null);
            this.dispatch('SET_CERTIFICATE_READY', null);
            this.dispatch('SET_QR_CODE', true);
            return;
        }
        if (!isTV && !isPhone) this.askCertificate({ action: 'status' });
        this.dispatch('SET_QR_CODE', false);
        this.dispatch('SET_CERTIFICATE_READY', { authorReused: payload.authorReused });
        this.notify({ type: 'success', key: 'alerts.certificateReady', toast: false });
    }

    onInstallationStatus(status) {
        this.dispatch('SET_STATE', status);
        if (status === 'installStatus.failed') {
            // The Error event that comes with it carries the reason.
            this.isJobErrorNext = true;
            this.setActivity(null);
            return;
        }
        this.showProgress(status);
    }

    showProgress(status) {
        const previous = this.activity;
        this.setActivity({
            id: previous?.id || createId('install'),
            app: appName(this.job),
            isRemoval: this.job?.kind === 'remove',
            status,
            // A reinstall copies the new version before it removes the old one: the bar must not go back.
            progress: Math.max(previous?.progress || 0, PROGRESS[status] || 5)
        });
    }

    onError(payload) {
        if (this.isJobErrorNext && payload?.code !== 'INSTALL_IN_PROGRESS') {
            this.isJobErrorNext = false;
            this.finishJob({ ok: false, error: payload });
            return;
        }
        this.setPending(null);
        this.showProblem(payload);
    }

    onJobState(job) {
        const isSnapshot = !this.hasJobSnapshot;
        const previous = this.job;
        this.hasJobSnapshot = true;
        // A restarted service no longer has the file for the retry.
        if (!job.id) this.removedApp = null;
        if (job.id !== previous?.id) {
            // After a reconnection the same job comes back, with its request still known here.
            if (job.id !== this.requestJobId) this.jobRequest = this.findRequest(job);
            this.requestJobId = job.id;
            this.isJobErrorNext = false;
        }
        this.setPending(null);
        this.setJob(job);
        // The service was restarted in the middle of an install, so nobody knows how it ended.
        if (!job.id && this.interruptedJob) {
            this.showProblem({ code: 'INSTALL_NO_RESPONSE', detail: 'The installer service stopped during the installation.' }, { app: appName(this.interruptedJob) });
        }
        this.interruptedJob = null;

        if (job.running) {
            const status = job.status || 'installStatus.preparing';
            if (job.id !== previous?.id) this.setActivity(null);
            this.dispatch('SET_STATE', status);
            this.showProgress(status);
            return;
        }

        this.setActivity(null);
        if (job.result) this.finishJob(job.result, isSnapshot);
        // Without a result the job stopped to ask for the Samsung sign-in.
        else if (previous?.running) this.dispatch('SET_STATE', null);
    }

    // The outcome arrives both as a job state and as its own event. Whichever is first is shown.
    finishJob(result, isSnapshot) {
        const { job } = this;
        const id = job.id;
        this.setActivity(null);
        // Its own event can come before the job state that ends the job.
        if (job.running) this.setJob({ ...job, running: false, result });
        if (this.shownJobId === id) return;
        const wasShown = isSnapshot && readShownJob() === String(id);
        const isRemoved = !result.ok && result.error?.context?.removed === true;
        this.shownJobId = id;
        storeShownJob(id);
        // After a reload the history is empty, and an app that is missing from the TV still needs its way back.
        if (wasShown && !isRemoved) return;
        if (!wasShown) this.dispatch('SET_STATE', !result.ok ? 'installStatus.failed' : job.kind === 'remove' ? 'installStatus.removed' : 'installStatus.installed');

        const app = appName(job);
        // While other apps are waiting, the list of the queue shows what became of each one.
        const goesOn = !!(job.marketFile || job.uploadId || job.repo) && !!this.queue && !this.queue.paused && this.queue.items.some(item => item.state === 'waiting');
        if (!result.ok) {
            const isListed = goesOn && !isRemoved && QUEUE_STOPPERS.indexOf(result.error?.code) === -1;
            const problem = this.showProblem(result.error, { app, repo: job.repo, jobId: id, silent: wasShown || isListed });
            if (isRemoved) this.removedApp = { packageId: problem.context.packageId, repo: job.repo, marketFile: job.marketFile, label: job.label, problem };
            else if (problem.code === 'AUTHOR_CERT_MISMATCH') this.removedApp = null;
            return;
        }
        if (this.removedApp && this.isSameApp(job, this.removedApp)) this.removedApp = null;
        if (job.kind === 'remove') {
            this.notify({ type: 'success', key: 'alerts.appRemoved', args: { app } });
            return;
        }
        const isTizenBrew = app === 'TizenBrew';
        this.notify({
            type: 'success',
            key: isTizenBrew ? (isTV ? 'alerts.installedTizenBrewTv' : 'alerts.installedTizenBrew') : 'alerts.installed',
            args: { app },
            action: isTizenBrew && !isTV ? 'openGuide' : undefined,
            toast: !goesOn
        });
        if (result.notice === 'CERTIFICATE_NOT_COPIED') this.notify({ type: 'warning', key: 'alerts.certificateNotCopied' });
    }

    setJob(job) {
        this.job = job;
        this.dispatch('SET_JOB', job);
    }

    setPending(request) {
        clearTimeout(this.answerTimer);
        this.pendingRequest = request;
        this.dispatch('SET_INSTALL_PENDING', !!request);
        if (!request) return;
        // The service accepts or refuses at once. Without an answer the connection is dead, and the state
        // sent after reconnecting tells what really happened.
        this.answerTimer = setTimeout(() => {
            const { socket } = this;
            socket.onopen = socket.onmessage = socket.onclose = null;
            socket.close();
            this.onClose();
        }, ANSWER_TIMEOUT);
    }

    // The message that repeats this job, or null when only another tab has the file.
    findRequest(job) {
        if (job.kind === 'remove') return null;
        const pending = this.pendingRequest;
        const { payload } = pending || {};
        // An earlier version, which would otherwise be repeated as the newest one.
        if (pending?.type === Events.AppVersions && payload.packageId === job.packageId) return pending;
        if (job.marketFile) return { type: Events.InstallPackage, payload: { marketFile: job.marketFile } };
        if (job.uploadId) return { type: Events.InstallPackage, payload: { uploadId: job.uploadId } };
        if (job.repo) return { type: Events.InstallPackage, payload: { url: job.repo } };
        if (pending?.type === Events.InstallFile && payload.label === job.label) return pending;
        if (pending?.type === Events.InstallPackage && repoName(payload.url) === (job.label || repoName(payload.url))) return pending;
        return job.kind === 'reinstall' && this.job && this.isSameApp(job, this.job) ? this.jobRequest : null;
    }

    isSameApp(a, b) {
        return !!a && ['packageId', 'repo', 'marketFile', 'label'].some(key => !!a[key] && a[key] === b[key]);
    }

    onConnectionStatus(payload) {
        const previous = this.connection;
        this.connection = payload;
        this.dispatch('SET_CONNECTION', payload);
        // The first status after opening the socket only describes the current situation.
        if (!previous) return;
        // The installer on the TV opens and closes its own connection around every install.
        if (isTV && !payload.code) return;

        const { status, ip, attempt } = payload;
        if (status === previous.status && attempt === previous.attempt) return;
        const noticeId = this.connectionNoticeId || createId('connection');

        if (status === 'CONNECTED') {
            this.dispatch('REMOVE_NOTIFICATION', connectFirstNotice);
            this.notify({ id: noticeId, type: 'success', key: 'alerts.tvConnected', args: { ip } });
            this.connectedNoticeId = noticeId;
            this.connectionNoticeId = null;
            // The app is missing from the TV until this install is repeated, so it is offered as soon as that is possible.
            if (this.canFinishReinstall()) this.dispatch('OPEN_PROBLEM', this.removedApp.problem);
            return;
        }

        this.hideConnectedNotice();
        // After the last step the TV only accepts itself. The final check tells the user so.
        const isExpected = this.finalCheck?.active && ['restart', 'done'].indexOf(this.finalCheck.state) !== -1;
        if (isExpected && status === 'DISCONNECTED') {
            if (this.connectionNoticeId) this.dispatch('REMOVE_NOTIFICATION', this.connectionNoticeId);
            this.connectionNoticeId = null;
            return;
        }
        if (status === 'RECONNECTING') {
            this.connectionNoticeId = noticeId;
            this.notify({ id: noticeId, type: 'warning', key: 'alerts.tvReconnecting', args: { ip, attempt: attempt || 1 } });
        } else if (status === 'UNSTABLE' || (status === 'DISCONNECTED' && previous.status === 'CONNECTED')) {
            this.connectionNoticeId = noticeId;
            this.notify({ id: noticeId, type: 'warning', key: status === 'UNSTABLE' ? 'alerts.tvUnstable' : 'alerts.tvLost', args: { ip } });
        } else if (status === 'ERROR') {
            // A failed manual connection is reported by the ConnectToTV answer instead.
            if (payload.code ? payload.code === 'RECONNECT_FAILED' : previous.status === 'RECONNECTING') {
                this.showProblem({ code: 'RECONNECT_FAILED', detail: payload.detail || payload.message, context: { ip } }, { noticeId });
            }
            this.connectionNoticeId = null;
        }
    }

    // Its text stops being true when an install starts or the TV disappears.
    hideConnectedNotice() {
        if (this.connectedNoticeId) this.dispatch('REMOVE_NOTIFICATION', this.connectedNoticeId);
        this.connectedNoticeId = null;
    }

    send(data) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            this.showProblem('SERVICE_OFFLINE');
            return false;
        }
        if ([Events.InstallPackage, Events.InstallFile, Events.UninstallPackage, Events.RemoveApp].indexOf(data.type) !== -1
            || data.type === Events.AppVersions && data.payload.action === 'install') {
            this.hideConnectedNotice();
            this.setPending(data);
        }
        this.socket.send(JSON.stringify(data));
        return true;
    }

    // Resolves with the answer. Never rejects: a service that does not answer is an answer with an error.
    ask(type, payload, timeout = 60000) {
        return new Promise(resolve => {
            if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
                resolve({ ok: false, error: { code: 'SERVICE_OFFLINE' } });
                return;
            }
            const question = { resolve, about: aboutOf(payload) };
            question.timer = setTimeout(() => {
                this.questions[type] = this.questions[type].filter(item => item !== question);
                resolve({ ok: false, error: { code: 'NO_ANSWER' } });
            }, timeout);
            this.questions[type] = (this.questions[type] || []).concat(question);
            this.socket.send(JSON.stringify({ type, payload }));
        });
    }

    answer(type, payload, all) {
        const waiting = this.questions[type] || [];
        // An answer that says which app it is about belongs to the question about that app.
        const about = aboutOf(payload);
        const answered = all ? waiting : waiting.filter(question => !about || question.about === about).slice(0, 1);
        this.questions[type] = waiting.filter(question => answered.indexOf(question) === -1);
        answered.forEach(question => {
            clearTimeout(question.timer);
            question.resolve(payload);
        });
    }

    askCertificate(payload) {
        return this.ask(Events.CertificateBackup, payload);
    }

    onQueue(queue) {
        const previous = this.queue;
        this.queue = queue;
        this.dispatch('SET_TOOLS', { queue });
        if (!previous || !previous.items.some(isOpen) || queue.items.some(isOpen) || queue.items.length < 2) return;
        const failed = queue.items.filter(item => item.state === 'failed').length;
        const count = queue.items.length - failed;
        this.notify(failed
            ? { type: 'warning', key: 'alerts.queueDoneWithErrors', args: { count, failed } }
            : { type: 'success', key: 'alerts.queueDone', args: { count } });
    }

    // `tvs` are the IDs of the TVs, when it is not only for the connected one.
    queueInstall(files, tvs) {
        return this.send({ type: Events.InstallQueue, payload: { action: 'add', files, tvs } });
    }

    // Several parts of the page want this list at the same time, and the TV should only be asked once.
    loadMyApps() {
        if (!this.myAppsRequest) {
            this.myAppsRequest = this.ask(Events.MyApps, {}).then(result => {
                this.myAppsRequest = null;
                if (result.apps) this.dispatch('SET_TOOLS', { myApps: result });
                return result;
            });
        }
        return this.myAppsRequest;
    }

    // Each file goes in its own message, because all of them together can be too large for one.
    queueUploads(files) {
        const start = Date.now().toString(36);
        const added = files.map(({ label, data }, index) => {
            const id = `upload:${start}-${index}`;
            return this.send({ type: Events.InstallQueue, payload: { action: 'upload', id, label, data } }) && { file: id, label };
        });
        return added.every(Boolean) && this.queueInstall(added);
    }

    installUpdate() {
        return this.send({ type: Events.AppInfo, payload: { action: 'install' } });
    }

    // After two minutes without the new version the user has to know that the service is gone.
    setRestarting(isRestarting) {
        clearTimeout(this.restartTimer);
        this.isRestarting = isRestarting;
        if (isRestarting) this.restartTimer = setTimeout(() => { this.isRestarting = false; }, 120000);
    }

    tellUpdated(version) {
        try {
            if (sessionStorage.getItem(UPDATED_KEY) !== version) return;
            sessionStorage.removeItem(UPDATED_KEY);
        } catch (_) { return; }
        this.notify({ type: 'success', key: 'update.done', args: { version } });
    }

    onAppInfo(appInfo) {
        // The service was replaced by another version while this page was open, so the page is the old one.
        if (this.version && this.version !== appInfo.version) {
            try { sessionStorage.setItem(UPDATED_KEY, appInfo.version); } catch (_) { }
            location.reload();
            return;
        }
        if (!this.version) this.tellUpdated(appInfo.version);
        this.version = appInfo.version;
        this.setRestarting(!!appInfo.install && appInfo.install.phase === 'restarting');
        this.dispatch('SET_TOOLS', { appInfo });
        // The dialog tells about an update that this program can install itself.
        if (!appInfo.update || appInfo.canInstall) return;
        const { version } = appInfo.update;
        try {
            if (localStorage.getItem(TOLD_VERSION_KEY) === version) return;
            localStorage.setItem(TOLD_VERSION_KEY, version);
        } catch (_) { }
        this.notify({ id: 'new-version', type: 'info', key: 'alerts.newVersion', args: { version }, action: 'openTools' });
    }

    // The service only searches the network while a page shows the result.
    watchTvs(readLastIp) {
        this.readLastIp = readLastIp;
        this.tvWatchers += 1;
        if (this.tvWatchers === 1) this.sendWatch();
        return () => {
            this.tvWatchers -= 1;
            if (!this.tvWatchers) this.sendWatch();
        };
    }

    sendWatch() {
        if (this.socket.readyState !== WebSocket.OPEN) return;
        this.socket.send(JSON.stringify({ type: Events.DiscoverTVs, payload: { active: this.tvWatchers > 0, lastIp: this.readLastIp() } }));
    }

    isBusy() {
        return !!this.pendingRequest || !!this.job?.running;
    }

    // Actions of an old problem reopened from the history would act on a different install.
    canActOn(problem) {
        if (this.isBusy()) return false;
        if (problem.context.removed) return this.canFinishReinstall() && this.removedApp.packageId === problem.context.packageId;
        return !!problem.jobId && problem.jobId === this.job?.id;
    }

    // The service keeps the file for the TV it removed the old version from.
    canFinishReinstall() {
        if (!this.removedApp?.packageId || this.isBusy()) return false;
        const { ip } = this.removedApp.problem.context;
        return isTV || !ip || !this.connection?.ip || ip === this.connection.ip;
    }

    finishReinstall() {
        return this.uninstallAndReinstall(this.removedApp.packageId);
    }

    canRetry() {
        return !this.isBusy() && !!this.jobRequest && !this.job?.result?.ok;
    }

    retryInstall() {
        return !!this.jobRequest && this.send(this.jobRequest);
    }

    // After a new sign-in the interrupted install goes on, also when it had already removed the old version.
    canContinue() {
        return this.canRetry() || this.canFinishReinstall();
    }

    continueInstall() {
        return this.continuesReinstall() ? this.finishReinstall() : this.retryInstall();
    }

    continuesReinstall() {
        return this.canFinishReinstall() && (!this.canRetry() || this.isSameApp(this.job, this.removedApp));
    }

    uninstallAndReinstall(packageId) {
        return this.send({ type: Events.UninstallPackage, payload: { packageId, reinstall: true } });
    }
}

export { Events, connectFirstNotice, getServiceUrl };
export default Client;
