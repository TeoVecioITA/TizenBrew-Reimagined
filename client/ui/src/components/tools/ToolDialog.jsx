import { useEffect, useRef } from 'preact/hooks';
import { createPortal } from 'react-dom';
import Modal, { DialogButton } from '../alerts/Modal.jsx';

// The page sits below the header in the stacking order, so its dialogs have to be drawn outside of it.
export default function ToolDialog({ name, initialFocus, ...props }) {
    return createPortal(<Modal name={`tool-${name}`} initialFocus={initialFocus || `tool-${name}-cancel`} {...props} />, document.body);
}

export function DialogField({ label, help, error, autoFocus, ...props }) {
    const input = useRef(null);
    const id = `tool-field-${props.name}`;

    // Later than the dialog, which first moves the focus to one of its buttons.
    useEffect(() => {
        if (!autoFocus) return;
        const timer = setTimeout(() => input.current.focus(), 60);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="tool-field">
            <label htmlFor={id}>{label}</label>
            <input
                {...props}
                id={id}
                ref={input}
                className={`dash-input ${error ? 'dash-input-invalid' : ''}`}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error || help ? `${id}-help` : undefined}
            />
            {(error || help) && <p id={`${id}-help`} className={error ? 'tool-error' : 'tool-help'} role={error ? 'alert' : undefined}>{error || help}</p>}
        </div>
    );
}

export { DialogButton };
