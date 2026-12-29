import {
    ArrowDownTrayIcon,
    ArrowUturnLeftIcon,
    ComputerDesktopIcon,
    LinkIcon,
    PowerIcon,
    PuzzlePieceIcon,
    TvIcon,
} from '@heroicons/react/24/outline';

export const LINKS = {
    notion: 'https://app.notion.com/p/TizenBrew-Guide-30437864d8618033bb03e818e894fd5c',
    discord: 'https://discord.gg/m2P7v8Y2qR',
};

// The TV example matches the placeholder of the installer's own TV address field.
export const EXAMPLE_IP = { pc: '192.168.1.20', tv: '192.168.1.25', local: '127.0.0.1' };

export const MOONLIGHT_REPO = 'OneLiberty/moonlight-chrome-tizen';
export const TIZENTUBE_MODULE = '@foxreis/tizentube';

// Texts live in setupGuide.steps.<key>.actions.<id>. `ipMap` highlights the address the step needs.
export const STEPS = [
    {
        key: 'prepare',
        icon: ComputerDesktopIcon,
        ipMap: 'both',
        actions: [
            { id: 'sameNetwork' },
            { id: 'ipv4', pcAddress: true },
        ],
        help: [],
    },
    {
        key: 'developerMode',
        icon: TvIcon,
        ipMap: 'pc',
        actions: [
            { id: 'openApps', visual: 'apps' },
            { id: 'enterCode', visual: 'code' },
            { id: 'turnOn' },
            { id: 'hostIp', visual: 'hostPc', pcAddress: true },
        ],
        help: [],
    },
    {
        key: 'restart',
        icon: PowerIcon,
        actions: [
            { id: 'tvIp', visual: 'tvNetwork' },
            { id: 'holdPower', visual: 'power' },
            { id: 'wait', tvFinder: true },
        ],
        help: [],
    },
    {
        key: 'connect',
        icon: LinkIcon,
        ipMap: 'tv',
        actions: [
            { id: 'openPage', openInstaller: true },
            { id: 'enterIp', visual: 'connect', tvFinder: true },
            { id: 'connect' },
        ],
        help: ['noConnection'],
    },
    {
        key: 'install',
        icon: ArrowDownTrayIcon,
        actions: [
            { id: 'installer', openInstaller: true },
            { id: 'signIn', visual: 'signIn' },
            { id: 'again', visual: 'order' },
            { id: 'tizenbrew' },
        ],
        tips: [{ id: 'sameComputer', warn: true }],
        help: ['blackPage', 'certificate', 'disconnected'],
    },
    {
        key: 'extras',
        icon: PuzzlePieceIcon,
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
        icon: ArrowUturnLeftIcon,
        optional: true,
        actions: [
            { id: 'reopen' },
            { id: 'localIp', visual: 'hostLocal', copy: EXAMPLE_IP.local },
            { id: 'restart', finalCheck: true },
            { id: 'open' },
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
    { id: 'shortcut', visual: 'modules', copy: TIZENTUBE_MODULE },
    { id: 'certificate', raw: 'install failed[118, -11], reason: Author certificate not match' },
];

export const isTv = typeof tizen !== 'undefined';
export const INSTALLER_ROUTE = isTv ? '/ui/dist/index.html' : '/ui/dist/index.html/desktop';
