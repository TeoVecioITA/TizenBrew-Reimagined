import { ArrowDownIcon, TvIcon, ArrowRightIcon, ArrowPathIcon, QuestionMarkCircleIcon } from '@heroicons/react/16/solid';
import { useContext, useState } from 'react';
import { GlobalStateContext } from '../components/ClientContext.jsx';
import Item from '../components/Item.jsx';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'preact-iso';
import { Events } from '../components/WebSocketClient.js';
import { useEffect } from 'preact/hooks';

export default function Desktop() {
    const context = useContext(GlobalStateContext);
    const { t } = useTranslation();
    const loc = useLocation();
    const [ip, setIp] = useState('');
    const connection = context.state.sharedData.connection || { status: 'DISCONNECTED' };
    const isConnecting = connection.status === 'CONNECTING' || connection.status === 'RECONNECTING';

    useEffect(() => {
        if (
            context.state.client !== null &&
            context.state.client.socket &&
            context.state.client.socket.readyState === WebSocket.OPEN
        ) {
        }
    }, [context.state.client, context.state.client?.socket?.readyState]);

    function onInputChange(event) {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const dataUrl = e.target.result;

                const base64Data = dataUrl.split(',')[1];

                context.state.client.send({
                    type: Events.InstallFile,
                    payload: base64Data
                });
            }

            reader.readAsDataURL(file);
        }
    }

    function connectToTv() {
        const address = ip.trim();
        if (!address) return;
        context.state.client?.send({ type: Events.ConnectToTV, payload: address });
    }

    return (
        <div className="relative isolate lg:px-8 xs:overflow-scroll xs:max-h-[90vh] lg:!overflow-visible lg:!max-h-[100%]">
            <input onChange={onInputChange} type="file" id="realFileInput" style="display: none;" />
            {context.state.sharedData.qrCodeShow && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
                    <div className="p-8 rounded-2xl shadow-2xl max-w-full">
                        <h3 className="text-3xl font-bold mb-4">{t('resigning.resigningRequired')}</h3>
                        <p className="text-xl mb-4 whitespace-pre">{t('resigning.resigningRequiredPCDesc')}</p>
                        <button
                            className="mb-4 inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-white font-semibold px-4 py-2 rounded-lg shadow-md"
                            onClick={() => {
                                window.open('https://account.samsung.com/mobile/account/check.do?serviceID=v285zxnl3h&actionID=StartOAuth2&accessToken=Y&redirect_uri=http://localhost:4794/signin/callback', '_blank');
                            }}
                        >
                            {t('resigning.resigningRequiredOpenAuthButton')}
                        </button>
                    </div>
                </div>
            )}
            <div className="mx-auto flex flex-wrap justify-center gap-4 top-4 relative">
                {context.state.sharedData.connectedToTV ? (
                    <>
                        <Item onClick={() => {
                            context.state.client.send({
                                type: Events.InstallPackage,
                                payload: {
                                    url: 'reisxd/TizenBrew'
                                }
                            })
                        }}>
                            <h3 className='text-indigo-400 text-base/7 font-semibold'>
                                <span className='flex items-center gap-2'>
                                    <ArrowDownIcon className='h-8 w-8 text-indigo-400' />
                                    {t('installer.installTB')}
                                </span>
                            </h3>
                        </Item>
                        <Item onClick={() => {
                            context.state.client.send({
                                type: Events.InstallPackage,
                                payload: {
                                    url: 'reisxd/TizenBrewInstaller'
                                }
                            })
                        }}>
                            <h3 className='text-indigo-400 text-base/7 font-semibold'>
                                <span className='flex items-center gap-2'>
                                    <ArrowDownIcon className='h-8 w-8 text-indigo-400' />
                                    {t('installer.installTBI')}
                                </span>
                            </h3>
                        </Item>
                        <Item onClick={() => {
                            loc.route('/ui/dist/index.html/install-from-gh');
                        }}>
                            <h3 className='text-indigo-400 text-base/7 font-semibold'>
                                <span className='flex items-center gap-2'>
                                    <ArrowDownIcon className='h-8 w-8 text-indigo-400' />
                                    {t('installer.installFromGH')}
                                </span>
                            </h3>
                        </Item>
                        <Item onClick={() => {
                            const realFileInput = document.getElementById('realFileInput');
                            realFileInput.click();
                        }}>
                            <h3 className='text-indigo-400 text-base/7 font-semibold'>
                                <span className='flex items-center gap-2'>
                                    <ArrowDownIcon className='h-8 w-8 text-indigo-400' />
                                    {t('installer.selectToInstall')}
                                </span>
                            </h3>
                        </Item>
                        <Item onClick={() => loc.route('/ui/dist/index.html/guide')}>
                            <h3 className='text-indigo-400 text-base/7 font-semibold'>
                                <span className='flex items-center gap-2'>
                                    <QuestionMarkCircleIcon className='h-8 w-8 text-indigo-400' />
                                    {t('setupGuide.openGuide')}
                                </span>
                            </h3>
                        </Item>
                    </>
                ) : (
                    <section className="connection-layout" aria-labelledby="connection-title">
                        <div className="connection-card">
                            <div className="connection-card-topline">
                                <span className="connection-step-mark"><TvIcon className="h-4 w-4" /></span>
                                <span>{t('installer.deviceSetup')}</span>
                                <span className={`connection-ready ${context.state.sharedData.serviceConnected ? 'is-ready' : 'is-offline'}`}>
                                    <span />
                                    {context.state.sharedData.serviceConnected ? t('installer.serviceReady') : t('installer.serviceOffline')}
                                </span>
                            </div>

                            <div className="connection-hero-icon"><TvIcon className="h-8 w-8" /></div>
                            <h1 id="connection-title" className="connection-title">{t('installer.connectToTV')}</h1>
                            <p className="connection-description">{t('installer.connectionSubtitle')}</p>

                            <label className="connection-label" htmlFor="tv-ip-address">{t('installer.ipAddress')}</label>
                            <div className="connection-input-wrap">
                                <span className="connection-input-icon" aria-hidden="true">IP</span>
                                <input
                                    id="tv-ip-address"
                                    type="text"
                                    inputMode="decimal"
                                    autoComplete="off"
                                    spellCheck="false"
                                    value={ip}
                                    onChange={(e) => setIp(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.keyCode === 65376) connectToTv();
                                    }}
                                    placeholder="192.168.1.25"
                                    aria-describedby="tv-ip-help"
                                />
                            </div>
                            <p id="tv-ip-help" className="connection-help">{t('installer.ipAddressHint')}</p>

                            <button
                                type="button"
                                disabled={!ip.trim() || !context.state.sharedData.serviceConnected || isConnecting}
                                aria-busy={isConnecting}
                                className={`connection-button ${ip.trim() && context.state.sharedData.serviceConnected ? 'can-connect' : ''}`}
                                onClick={connectToTv}
                            >
                                {isConnecting ? <ArrowPathIcon className="connection-spinner h-5 w-5" /> : <span>{t('installer.connectToTV')}</span>}
                                {!isConnecting && <ArrowRightIcon className="h-5 w-5" />}
                            </button>

                            <div className="connection-card-footer">
                                <span className="connection-footer-dot" />
                                <span>{t('installer.sameNetworkHint')}</span>
                            </div>
                            <button
                                type="button"
                                className="connection-guide-link"
                                onClick={() => loc.route('/ui/dist/index.html/guide')}
                            >
                                {t('setupGuide.openGuide')}
                                <ArrowRightIcon className="h-4 w-4" />
                            </button>
                            {isConnecting && <p className="connection-live-status" aria-live="polite">{t(`connection.${connection.status}`)}</p>}
                        </div>
                    </section>
                )
                }
            </div>
        </div>
    );
}
