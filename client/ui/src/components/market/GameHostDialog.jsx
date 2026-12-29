import { ArrowPathIcon, ArrowTopRightOnSquareIcon, CheckIcon, ComputerDesktopIcon } from '@heroicons/react/24/solid';
import { useContext, useEffect, useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import CopyValue from '../guide/CopyValue.jsx';
import ToolDialog, { DialogButton } from '../tools/ToolDialog.jsx';
import { Events } from '../WebSocketClient.js';
import '../../styles/guide.css';

const CHECK_EVERY = 4000;
const PIN_PAGE = 'https://localhost:47990/pin';
const programs = [
    { name: 'Sunshine', url: 'https://github.com/LizardByte/Sunshine/releases/latest' },
    { name: 'Apollo', url: 'https://github.com/ClassicOldSong/Apollo/releases/latest' },
    { name: 'Vibepollo', url: 'https://github.com/Nonary/Vibepollo/releases/latest' }
];

/** Leads from the program on this computer to the PIN that connects it with the app on the TV. */
export default function GameHostDialog({ app, onClose }) {
    const { state } = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const [host, setHost] = useState(null);
    const isRunning = !!host && host.isRunning;

    useEffect(() => {
        let timer = null;
        let isOpen = true;
        async function check() {
            const result = await state.client.ask(Events.GameHost, {}, 10000);
            if (!isOpen) return;
            if (!result.error) setHost(result);
            timer = setTimeout(check, CHECK_EVERY);
        }
        check();
        return () => {
            isOpen = false;
            clearTimeout(timer);
        };
    }, []);

    return (
        <ToolDialog
            name="game-host"
            title={t('gameHost.title')}
            icon={<ComputerDesktopIcon aria-hidden="true" />}
            onClose={onClose}
            footer={<DialogButton focusKey="tool-game-host-cancel" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>}
        >
            <ol className="game-steps">
                <li className={isRunning ? 'is-finished' : ''}>
                    <span className="final-mark" aria-hidden="true">{isRunning ? <CheckIcon /> : host ? 1 : <ArrowPathIcon className="dash-spinner" />}</span>
                    <div>
                        <h3 role="status">{t(!host ? 'gameHost.checking' : isRunning ? 'gameHost.running' : 'gameHost.stopped')}</h3>
                        {host && !isRunning && (
                            <>
                                <p>{t('gameHost.stoppedText')}</p>
                                <div className="tool-actions">
                                    {programs.map(program => (
                                        <a key={program.name} className="market-button" href={program.url} target="_blank" rel="noopener noreferrer">
                                            <span>{program.name}</span><ArrowTopRightOnSquareIcon />
                                        </a>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </li>
                <li>
                    <span className="final-mark" aria-hidden="true">2</span>
                    <div>
                        <h3>{isRunning && host.name ? t('gameHost.choose', { app: app.name, computer: host.name }) : t('gameHost.chooseAny', { app: app.name })}</h3>
                        {host && host.address && (
                            <>
                                <p>{t('gameHost.address')}</p>
                                <CopyValue value={host.address} />
                            </>
                        )}
                    </div>
                </li>
                <li>
                    <span className="final-mark" aria-hidden="true">3</span>
                    <div>
                        <h3>{t('gameHost.pin')}</h3>
                        <p>{t('gameHost.pinText')}</p>
                        <div className="tool-actions">
                            <a className={`market-button ${isRunning ? 'market-button-install' : ''}`} href={PIN_PAGE} target="_blank" rel="noopener noreferrer">
                                <span>{t('gameHost.openPin')}</span><ArrowTopRightOnSquareIcon />
                            </a>
                        </div>
                    </div>
                </li>
            </ol>
            <p className="tool-help">{t('gameHost.firewall')}</p>
        </ToolDialog>
    );
}
