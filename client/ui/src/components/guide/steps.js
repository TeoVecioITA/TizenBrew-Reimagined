export const LINKS = {
    notion: 'https://app.notion.com/p/TizenBrew-Guide-30437864d8618033bb03e818e894fd5c',
    discord: 'https://discord.gg/m2P7v8Y2qR',
};

// The TV example matches the placeholder of the installer's own TV address field.
export const EXAMPLE_IP = { pc: '192.168.1.20', tv: '192.168.1.25', local: '127.0.0.1' };

export const MOONLIGHT_REPO = 'OneLiberty/moonlight-chrome-tizen';
export const TIZENTUBE_MODULE = '@foxreis/tizentube';

// Texts live in setupGuide.steps.<key>.actions.<id>. `pictures` are the names of the pictures in src/assets/guide,
// and `visual` is the drawing that takes their place until they exist.
export const STEPS = [
    {
        key: 'prepare',
        actions: [
            { id: 'sameNetwork' },
            { id: 'ipv4', pcAddress: true },
        ],
        help: [],
    },
    {
        key: 'developerMode',
        actions: [
            { id: 'openApps', pictures: ['home', 'app-settings', 'settings-page'], visual: 'apps' },
            { id: 'enterCode', pictures: ['remote', 'keypad'], visual: 'code' },
            { id: 'turnOn' },
            { id: 'hostIp', pictures: ['host-pc'], visual: 'hostPc', pcAddress: true },
        ],
        help: [],
    },
    {
        key: 'restart',
        actions: [
            { id: 'tvIp', pictures: ['menu-settings', 'menu-connections', 'menu-network', 'menu-network-status', 'menu-ip-settings'], visual: 'tvNetwork' },
            { id: 'holdPower', pictures: ['power', 'logo'], visual: 'power' },
            { id: 'wait' },
        ],
        help: [],
    },
    {
        key: 'connect',
        actions: [
            { id: 'openPage', openInstaller: true },
            { id: 'enterIp', visual: 'connect', tvFinder: true },
            { id: 'connect' },
        ],
        help: ['noConnection'],
    },
    {
        key: 'install',
        actions: [
            { id: 'installer', openInstaller: true },
            { id: 'signIn', pictures: ['sign-in', 'page-black', 'page-finished'], visual: 'signIn' },
            { id: 'again', visual: 'order' },
            { id: 'tizenbrew', pictures: ['tizenbrew'] },
        ],
        tips: [{ id: 'sameComputer', warn: true }],
        help: ['blackPage', 'certificate', 'disconnected'],
    },
    {
        key: 'extras',
        optional: true,
        actions: [
            { id: 'repository', visual: 'github', copy: MOONLIGHT_REPO, openInstaller: true },
            { id: 'confirm' },
        ],
        tips: [{ id: 'included' }],
        help: ['disconnected'],
    },
    {
        key: 'restore',
        optional: true,
        actions: [
            { id: 'reopen' },
            { id: 'localIp', pictures: ['host-local'], visual: 'hostLocal', copy: EXAMPLE_IP.local },
            { id: 'restart', finalCheck: true },
            { id: 'open', pictures: ['tizentube'] },
        ],
        tips: [{ id: 'rtl' }, { id: 'later', warn: true }],
        help: ['shortcut'],
    },
];

export const TROUBLES = [
    { id: 'noConnection' },
    { id: 'disconnected' },
    { id: 'systemUpdate' },
    { id: 'blackPage' },
    { id: 'shortcut', pictures: ['modules'], visual: 'modules', copy: TIZENTUBE_MODULE },
    { id: 'certificate', raw: 'install failed[118, -11], reason: Author certificate not match' },
];

export const isTv = typeof tizen !== 'undefined';
export const INSTALLER_ROUTE = isTv ? '/ui/dist/index.html' : '/ui/dist/index.html/desktop';
