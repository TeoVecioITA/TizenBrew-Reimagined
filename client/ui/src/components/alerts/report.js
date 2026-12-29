export const REPOSITORY = 'https://github.com/TeoVecioITA/TizenBrew-Reimagined';
export const NEW_ISSUE = `${REPOSITORY}/issues/new`;

const MAX_DETAIL = 1200;

// Issues are public. The user sees the text before sending it, but may not notice an address in it.
export function hidePrivate(text) {
    return String(text || '')
        .replace(/([A-Za-z]:\\+Users\\+|\/home\/|\/Users\/)[^\\/"'\r\n]+/g, '$1***')
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
        .replace(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[device]')
        .replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, '[address]')
        .replace(/[A-Za-z0-9+/=_-]{40,}/g, '[hidden]');
}

/** The page for telling that an app does not work, with the TV and the package already in it. */
export function appReportUrl({ app, variant, tvModel, tizen, version }) {
    const body = [
        '### What happens',
        '<!-- For example: it does not open, the screen stays black. You can write in your own language. -->',
        '',
        '',
        '### Details',
        `- App: ${app.name}`,
        `- Package: ${variant.file}${variant.version ? ` (${variant.version})` : ''}`,
        `- TV: ${hidePrivate(tvModel) || ''}`,
        `- Tizen: ${tizen || ''}`,
        `- TizenBrew Reimagined: ${version || 'unknown'}`
    ].join('\n');
    return `${NEW_ISSUE}?title=${encodeURIComponent(`App does not work: ${app.name}`)}&body=${encodeURIComponent(body)}`;
}

/** The page for a new issue, with everything the installer knows about the problem already in it. */
export function reportUrl({ code, detail, context }, { title, version }) {
    const app = context.repo || context.marketFile || context.app;
    const text = hidePrivate(detail).slice(0, MAX_DETAIL).replace(/`{3,}/g, "'''").trim();
    const body = [
        '### What happened',
        '<!-- What were you doing? You can write in your own language. -->',
        '',
        '',
        '### TV model and year',
        '',
        '',
        '### Details',
        `- Error: \`${code}\``,
        app ? `- App: ${hidePrivate(app)}` : null,
        `- TizenBrew Reimagined: ${version || 'unknown'}`,
        `- Computer: ${navigator.platform || 'unknown'}`,
        text ? `\n\`\`\`\n${text}\n\`\`\`` : null
    ].filter(line => line !== null).join('\n');
    return `${NEW_ISSUE}?title=${encodeURIComponent(`${title} (${code})`)}&body=${encodeURIComponent(body)}`;
}
