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

export default function useGuideProgress() {
    const [progress, setProgress] = useState(load);

    function save(step, done) {
        setProgress({ step, done });
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: STEPS[step].key, done }));
        } catch (_) { }
    }

    return {
        step: progress.step,
        done: progress.done,
        goTo: step => save(step, progress.done),
        complete: nextStep => {
            const key = STEPS[progress.step].key;
            const done = progress.done.indexOf(key) === -1 ? [...progress.done, key] : progress.done;
            save(nextStep, done);
        },
        reset: () => save(0, []),
    };
}
