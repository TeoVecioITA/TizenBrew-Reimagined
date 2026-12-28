import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import { GuideButton } from './focus.jsx';

async function copyText(value) {
    if (navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(value);
            return true;
        } catch (_) { }
    }
    const field = document.createElement('textarea');
    field.value = value;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    const active = document.activeElement;
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (_) { }
    document.body.removeChild(field);
    if (active && active.focus) active.focus();
    return copied;
}

export default function CopyValue({ value }) {
    const { t } = useTranslation();
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (result !== 'copied') return;
        const timer = setTimeout(() => setResult(null), 2500);
        return () => clearTimeout(timer);
    }, [result]);

    const Icon = result === 'copied' ? CheckIcon : ClipboardDocumentIcon;
    return (
        <div className="guide-copy">
            <code>{value}</code>
            <GuideButton
                className="guide-small-button"
                aria-label={t('setupGuide.copyValue', { value })}
                onClick={async () => setResult(await copyText(value) ? 'copied' : 'failed')}
            >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {result === 'copied' ? t('setupGuide.copied') : t('setupGuide.copy')}
            </GuideButton>
            <span role="status" className={result === 'failed' ? 'guide-copy-failed' : 'sr-only'}>
                {result === 'failed' && t('setupGuide.copyFallback')}
                {result === 'copied' && t('setupGuide.copied')}
            </span>
        </div>
    );
}
