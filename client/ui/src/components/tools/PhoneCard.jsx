import { DevicePhoneMobileIcon } from '@heroicons/react/24/solid';
import qrcode from 'qrcode-generator';
import { useContext, useMemo } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { GlobalStateContext } from '../ClientContext.jsx';
import { FocusButton } from '../Item.jsx';
import { Events } from '../WebSocketClient.js';
import ToolCard from './ToolCard.jsx';

function QrCode({ text, label }) {
    const { path, size } = useMemo(() => {
        const code = qrcode(0, 'M');
        code.addData(text);
        code.make();
        const count = code.getModuleCount();
        let squares = '';
        for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) if (code.isDark(row, column)) squares += `M${column + 4} ${row + 4}h1v1h-1z`;
        return { path: squares, size: count + 8 };
    }, [text]);
    return <svg className="phone-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>;
}

/** Lets a phone at home use this page, while it is switched on here. */
export default function PhoneCard() {
    const { state } = useContext(GlobalStateContext);
    const { t, i18n } = useTranslation();
    const { phone, serviceConnected } = state.sharedData;
    const isActive = !!phone && phone.active;
    const change = active => state.client.send({
        type: Events.PhoneAccess,
        payload: { active, texts: { lang: i18n.language, title: t('phone.pin.title'), text: t('phone.pin.text'), wrong: t('phone.pin.wrong'), button: t('phone.pin.button') } }
    });

    return (
        <ToolCard id="phone" icon={<DevicePhoneMobileIcon />} title={t('phone.title')} text={t('phone.text')}>
            {phone && phone.problem && <p className="tool-error" role="alert">{t(`phone.problems.${phone.problem}`)}</p>}
            {isActive && (
                <div className="phone-access">
                    <QrCode text={phone.address} label={t('phone.code')} />
                    <div>
                        <p>{t('phone.scan')}</p>
                        <p className="phone-pin"><span>PIN</span> <strong>{phone.pin}</strong></p>
                        <p className="tool-help">{phone.address}</p>
                        <p className="tool-help" role="status">{t('phone.connected', { count: phone.phones })}</p>
                    </div>
                </div>
            )}
            {isActive && <p className="tool-help">{t('phone.firewall')}</p>}
            <div className="tool-actions">
                <FocusButton className={`market-button ${isActive ? '' : 'market-button-install'}`} focusKey="phone-switch" disabled={!serviceConnected} onClick={() => change(!isActive)}>
                    {t(isActive ? 'phone.stop' : 'phone.start')}
                </FocusButton>
            </div>
        </ToolCard>
    );
}
