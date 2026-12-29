import { useEffect, useState } from 'preact/hooks';

// The descriptions of the catalog are in English. Chrome and Edge can translate them on this computer, without
// sending them anywhere. Where that is not possible they stay in English.

const translators = {};
const texts = {};
const listeners = new Set();
const changed = () => listeners.forEach(listener => listener());
const isAvailable = () => typeof self !== 'undefined' && 'Translator' in self;

function prepare(language, isAsked) {
    const known = translators[language];
    if (known && !(isAsked && known.state === 'needs-download')) return known;
    const entry = translators[language] = { state: 'checking', translator: null };
    const pair = { sourceLanguage: 'en', targetLanguage: language };
    const create = () => {
        entry.state = 'loading';
        changed();
        return self.Translator.create(pair).then(translator => {
            entry.translator = translator;
            entry.state = 'ready';
        });
    };
    // The browser only downloads a language after a click.
    (isAsked ? create() : self.Translator.availability(pair).then(state => {
        if (state === 'available') return create();
        entry.state = state === 'unavailable' ? 'impossible' : 'needs-download';
    })).catch(() => { entry.state = 'impossible'; }).then(changed);
    return entry;
}

function useChanges() {
    const [, setCount] = useState(0);
    useEffect(() => {
        const listener = () => setCount(count => count + 1);
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, []);
}

const codeOf = language => String(language || 'en').split('-')[0];

/** Returns the text to show and its language. */
export function useTranslated(text, language) {
    useChanges();
    const code = codeOf(language);
    const canTranslate = code !== 'en' && !!text && isAvailable();
    const key = `${code}:${text}`;
    const entry = canTranslate ? prepare(code) : null;
    const isReady = !!entry && entry.state === 'ready';

    useEffect(() => {
        if (!isReady || texts[key] !== undefined) return;
        texts[key] = null;
        entry.translator.translate(text).then(result => { texts[key] = result; }, () => { }).then(changed);
    }, [isReady, key]);

    return canTranslate && texts[key] ? { text: texts[key], language: code } : { text, language: 'en' };
}

/** 'needs-download' when a click can make the translation possible, otherwise the state it is in. */
export function useTranslator(language) {
    useChanges();
    const code = codeOf(language);
    if (code === 'en' || !isAvailable()) return { state: 'impossible' };
    return { state: prepare(code).state, download: () => { prepare(code, true); changed(); } };
}
