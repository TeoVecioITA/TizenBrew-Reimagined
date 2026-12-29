import { useState } from 'react';
import { STEPS } from './steps.js';

const STORAGE_KEY = 'tb-guide-progress';

function load() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        const step = STEPS.findIndex(item => item.key === saved.step);
        const done = Array.isArray(saved.done) ? saved.done : [];
        return {
            step: Math.max(step, 0),
            done: STEPS.map(item => item.key).filter(key => done.indexOf(key) !== -1),
        };
    } catch (_) {
        return { step: 0, done: [] };
    }
}

/** The step that is being read and the ones that are done, also the next time the guide is opened. */
export default function useGuideProgress() {
    const [progress, setProgress] = useState(load);

    function save(change) {
        setProgress(current => {
            const next = change(current);
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: STEPS[next.step].key, done: next.done }));
            } catch (_) { }
            return next;
        });
    }

    return {
        step: progress.step,
        done: progress.done,
        goTo: step => save(({ done }) => ({ step, done })),
        toggle: key => save(({ step, done }) => ({ step, done: done.indexOf(key) === -1 ? [...done, key] : done.filter(item => item !== key) })),
        reset: () => save(() => ({ step: 0, done: [] })),
    };
}
