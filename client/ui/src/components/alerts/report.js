export const REPOSITORY = 'https://github.com/TeoVecioITA/TizenBrew-Reimagined';
export const NEW_ISSUE = `${REPOSITORY}/issues/new`;

const MAX_DETAIL = 1200;
// GitHub refuses links of about 7500 characters, and makes them longer for people who still have to sign in.
const MAX_LINK = 5500;

// Issues are public. The user sees the text before sending it, but may not notice an address in it.
export function hidePrivate(text) {
    return String(text || '')
        .replace(/([A-Za-z]:\\+Users\\+|\/home\/|\/Users\/)[^\\/"'\r\n]+/g, '$1***')
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
        .replace(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[device]')
        .replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, '[address]')
        .replace(/[A-Za-z0-9+/=_-]{40,}/g, '[hidden]');
}

export function browserName(agent = navigator.userAgent) {
    const found = /(Edg|OPR|Firefox|Chrome)\/(\d+)/.exec(agent.replace(/Chrome\/\d+(?=.*(?:Edg|OPR)\/)/, '')) || /Version\/(\d+).*(Safari)/.exec(agent);
    if (!found) return 'another browser';
    const names = { Edg: 'Edge', OPR: 'Opera' };
    return found[2] === 'Safari' ? `Safari ${found[1]}` : `${names[found[1]] || found[1]} ${found[2]}`;
}

/** The form for a new issue (.github/ISSUE_TEMPLATE/problem.yml) with its fields already filled in. */
export function issueUrl({ title, problem, system, tv, details = [], log = [] }) {
    const build = lines => {
        const diagnostics = details.concat(lines.length ? ['', 'Latest events:'] : [], lines).join('\n');
        const fields = { template: 'problem.yml', title, problem, system, tv, diagnostics };
        return `${NEW_ISSUE}?${Object.keys(fields).filter(name => fields[name])
            .map(name => `${name}=${encodeURIComponent(fields[name]).replace(/%20/g, '+')}`).join('&')}`;
    };
    // The oldest events matter least.
    let lines = log;
    while (lines.length && build(lines).length > MAX_LINK) lines = lines.slice(1);
    return build(lines);
}

/** An app that does not work, with its package. */
export const appIssue = (app, variant) => ({
    title: `App does not work: ${app.name}`,
    problem: `The app ${app.name} does not work.\n\nWhat happens: `,
    details: [`App: ${variant.file}${variant.version ? ` (${variant.version})` : ''}`]
});

/** Everything the installer knows about a problem that it showed. `title` is its name in English. */
export function problemIssue({ code, detail, context }, title) {
    const app = context.repo || context.marketFile || context.app;
    const text = hidePrivate(detail).slice(0, MAX_DETAIL).trim();
    return {
        title: `${title} (${code})`,
        problem: `The program said: ${title} (${code}).\n\nWhat I was doing: `,
        details: [`Error: ${code}`, app && `App: ${hidePrivate(app)}`, text].filter(Boolean)
    };
}
