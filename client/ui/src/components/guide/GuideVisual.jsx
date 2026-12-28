import { useTranslation } from 'react-i18next';
import { EXAMPLE_IP, MOONLIGHT_REPO, TIZENTUBE_MODULE } from './steps.js';

const FONT = 'Segoe UI, Arial, sans-serif';
const MONO = 'Consolas, monospace';
const PC = '#67e8f9';
const TV = '#c4b5fd';
const LOCAL = '#6ee7b7';

const scenes = {
    apps: Apps,
    code: Code,
    hostPc: props => <HostIp {...props} ip={EXAMPLE_IP.pc} color={PC} />,
    hostLocal: props => <HostIp {...props} ip={EXAMPLE_IP.local} color={LOCAL} />,
    tvNetwork: TvNetwork,
    power: Power,
    connect: Connect,
    signIn: SignIn,
    order: Order,
    github: Github,
    modules: Modules,
};

// Decorative on purpose: every scene repeats what the text next to it already says.
export default function GuideVisual({ name }) {
    const { t } = useTranslation();
    const Scene = scenes[name];
    return (
        <svg viewBox="0 0 400 190" className="guide-visual" aria-hidden="true" focusable="false">
            <rect x="1" y="1" width="398" height="188" rx="16" fill="#0b1426" stroke="#33445e" />
            <Scene t={t} />
        </svg>
    );
}

function Text({ x, y, size = 13, color = '#e2e8f0', bold, mono, anchor, children }) {
    return (
        <text x={x} y={y} fill={color} fontSize={size} fontWeight={bold ? 700 : 400} fontFamily={mono ? MONO : FONT} textAnchor={anchor}>
            {children}
        </text>
    );
}

function TvScreen({ children }) {
    return (
        <g>
            <rect x="24" y="16" width="352" height="152" rx="9" fill="#17253c" stroke="#64748b" strokeWidth="3" />
            <path d="M160 178h80" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
            {children}
        </g>
    );
}

function Browser({ children }) {
    return (
        <g>
            <rect x="16" y="14" width="368" height="162" rx="9" fill="#17253c" stroke="#475569" />
            <path d="M16 38V23a9 9 0 0 1 9-9h350a9 9 0 0 1 9 9v15z" fill="#263850" />
            <circle cx="31" cy="26" r="4" fill="#fb7185" /><circle cx="44" cy="26" r="4" fill="#fbbf24" /><circle cx="57" cy="26" r="4" fill="#34d399" />
            {children}
        </g>
    );
}

function Button({ x, y, width, children }) {
    return (
        <g>
            <rect x={x} y={y} width={width} height="32" rx="8" fill="#2563eb" />
            <Text x={x + width / 2} y={y + 21} color="#fff" bold={true} anchor="middle">{children}</Text>
        </g>
    );
}

function Apps({ t }) {
    return (
        <TvScreen>
            <Text x="42" y="48" size={18} bold={true}>{t('setupGuide.visuals.apps')}</Text>
            <rect x="232" y="28" width="130" height="32" rx="16" fill="#0e4a5c" stroke={PC} strokeWidth="2" />
            <circle cx="250" cy="44" r="6" fill="none" stroke={PC} strokeWidth="4" strokeDasharray="3 1.7" />
            <Text x="264" y="49" bold={true}>{t('setupGuide.visuals.settings')}</Text>
            {[0, 1, 2, 3, 4, 5, 6, 7].map(item => (
                <rect key={item} x={42 + (item % 4) * 82} y={74 + Math.floor(item / 4) * 44} width="70" height="34" rx="7" fill="#2b3f5e" />
            ))}
        </TvScreen>
    );
}

function Code({ t }) {
    return (
        <g>
            <rect x="24" y="12" width="104" height="166" rx="20" fill="#1e2d45" stroke="#64748b" strokeWidth="2" />
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit, index) => {
                const x = index === 9 ? 76 : 46 + (index % 3) * 30;
                const y = 42 + Math.floor(index / 3) * 36;
                const needed = index < 5;
                return (
                    <g key={digit}>
                        <circle cx={x} cy={y} r="13" fill={needed ? '#0e7490' : '#2b3f5e'} stroke={needed ? PC : 'none'} strokeWidth="2" />
                        <Text x={x} y={y + 5} size={14} bold={needed} color={needed ? '#fff' : '#94a3b8'} anchor="middle">{digit}</Text>
                    </g>
                );
            })}
            <path d="M140 95h22m-8-8 8 8-8 8" fill="none" stroke={PC} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="174" y="30" width="208" height="126" rx="9" fill="#17253c" stroke="#64748b" strokeWidth="3" />
            <path d="M250 168h56" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
            <Text x="278" y="74" size={26} bold={true} color={PC} anchor="middle">1 2 3 4 5</Text>
            <rect x="188" y="92" width="180" height="40" rx="8" fill="#2b3f5e" />
            <Text x="278" y="117" bold={true} anchor="middle">{t('setupGuide.visuals.developerMode')}</Text>
        </g>
    );
}

function HostIp({ t, ip, color }) {
    return (
        <TvScreen>
            <Text x="44" y="60" size={14} bold={true}>{t('setupGuide.visuals.developerMode')}</Text>
            <rect x="306" y="42" width="50" height="26" rx="13" fill="#15803d" />
            <circle cx="343" cy="55" r="9" fill="#fff" />
            <Text x="298" y="60" color="#86efac" bold={true} anchor="end">{t('setupGuide.visuals.on')}</Text>
            <Text x="44" y="103" size={14} bold={true}>Host PC IP</Text>
            <rect x="190" y="80" width="166" height="36" rx="8" fill="#0b1426" stroke={color} strokeWidth="2" />
            <Text x="273" y="104" size={16} bold={true} mono={true} color={color} anchor="middle">{ip}</Text>
            <rect x="276" y="128" width="80" height="28" rx="8" fill="#2563eb" />
            <Text x="316" y="147" color="#fff" bold={true} anchor="middle">OK</Text>
        </TvScreen>
    );
}

function TvNetwork({ t }) {
    return (
        <TvScreen>
            <Text x="44" y="48" size={17} bold={true}>{t('setupGuide.visuals.network')}</Text>
            <Text x="44" y="82" color="#a9b9ce">{t('setupGuide.visuals.status')}</Text>
            <Text x="352" y="82" color="#86efac" bold={true} anchor="end">{t('setupGuide.visuals.connected')}</Text>
            <rect x="36" y="98" width="328" height="42" rx="8" fill="#312e63" stroke={TV} strokeWidth="2" />
            <Text x="48" y="124" size={14} bold={true}>{t('setupGuide.visuals.ipAddress')}</Text>
            <Text x="352" y="125" size={17} bold={true} mono={true} color={TV} anchor="end">{EXAMPLE_IP.tv}</Text>
        </TvScreen>
    );
}

function Power({ t }) {
    return (
        <g>
            <rect x="46" y="12" width="66" height="166" rx="22" fill="#1e2d45" stroke="#64748b" strokeWidth="2" />
            <circle cx="79" cy="44" r="25" fill="none" stroke="#fb7185" strokeWidth="2" strokeDasharray="5 4" />
            <circle cx="79" cy="44" r="17" fill="#be123c" />
            <path d="M79 35v8m-6-4a8 8 0 1 0 12 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="79" cy="98" r="19" fill="#2b3f5e" /><circle cx="79" cy="98" r="7" fill="#17253c" />
            <rect x="66" y="132" width="26" height="9" rx="4.5" fill="#2b3f5e" />
            <path d="M126 95h22m-8-8 8 8-8 8" fill="none" stroke={PC} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="162" y="26" width="220" height="130" rx="9" fill="#020617" stroke="#64748b" strokeWidth="3" />
            <path d="M242 168h60" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
            <Text x="272" y="92" size={26} bold={true} color="#fff" anchor="middle">SAMSUNG</Text>
            <Text x="272" y="126" color="#cbd5e1" anchor="middle">{t('setupGuide.visuals.releaseNow')}</Text>
        </g>
    );
}

function Connect({ t }) {
    return (
        <Browser>
            <Text x="36" y="68" size={14} bold={true}>{t('installer.ipAddress')}</Text>
            <rect x="36" y="78" width="328" height="36" rx="8" fill="#0b1426" stroke={TV} strokeWidth="2" />
            <Text x="50" y="102" size={16} bold={true} mono={true} color={TV}>{EXAMPLE_IP.tv}</Text>
            <Button x={36} y={128} width={328}>{t('installer.connectToTV')}</Button>
        </Browser>
    );
}

function SignIn({ t }) {
    return (
        <Browser>
            <rect x="17" y="38" width="366" height="137" fill="#000" />
            <circle cx="200" cy="86" r="17" fill="none" stroke="#334155" strokeWidth="5" />
            <path d="M200 69a17 17 0 0 1 17 17" fill="none" stroke={PC} strokeWidth="5" strokeLinecap="round" />
            <Text x="200" y="136" size={15} bold={true} anchor="middle">{t('setupGuide.visuals.blackPage')}</Text>
            <Text x="200" y="157" color="#cbd5e1" anchor="middle">{t('setupGuide.visuals.blackPageWait')}</Text>
        </Browser>
    );
}

function Order({ t }) {
    const rows = [
        ['TizenBrew Installer', 'orderCertificate'],
        ['TizenBrew Installer', 'orderInstaller'],
        ['TizenBrew', 'orderTizenbrew'],
    ];
    return (
        <g>
            {rows.map(([app, note], index) => (
                <g key={note}>
                    <rect x="20" y={18 + index * 54} width="360" height="44" rx="10" fill={index === 1 ? '#0e4a5c' : '#1e2d45'} stroke={index === 1 ? PC : '#475569'} strokeWidth={index === 1 ? 2 : 1} />
                    <circle cx="44" cy={40 + index * 54} r="13" fill="#2563eb" />
                    <Text x="44" y={45 + index * 54} size={14} color="#fff" bold={true} anchor="middle">{index + 1}</Text>
                    <Text x="68" y={45 + index * 54} size={14} bold={true}>{app}</Text>
                    <Text x="368" y={45 + index * 54} size={12} color="#cbd5e1" anchor="end">{t(`setupGuide.visuals.${note}`)}</Text>
                </g>
            ))}
        </g>
    );
}

function Github({ t }) {
    return (
        <Browser>
            <Text x="36" y="70" size={14} bold={true}>{t('installer.installFromGH')}</Text>
            <rect x="36" y="84" width="328" height="38" rx="8" fill="#0b1426" stroke={PC} strokeWidth="2" />
            <Text x="48" y="108" size={14} mono={true}>{MOONLIGHT_REPO}</Text>
            <Text x="36" y="150" color="#cbd5e1">{t('setupGuide.visuals.repositoryFormat')}</Text>
        </Browser>
    );
}

function Modules() {
    return (
        <TvScreen>
            <Text x="44" y="50" size={17} bold={true}>Module Manager</Text>
            <rect x="40" y="70" width="320" height="48" rx="9" fill="#0e4a5c" stroke={PC} strokeWidth="2" />
            <Text x="54" y="99" size={15} bold={true} mono={true}>{TIZENTUBE_MODULE}</Text>
            <circle cx="336" cy="94" r="13" fill="#2563eb" />
            <path d="M336 88v12m-6-6h12" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="40" y="128" width="320" height="26" rx="8" fill="#2b3f5e" />
        </TvScreen>
    );
}
