import '../../styles/tools.css';

export default function ToolCard({ id, icon, title, text, children }) {
    return (
        <section className="tool-card" aria-labelledby={`tool-${id}-title`}>
            <div className="tool-head">
                <span className="tool-icon" aria-hidden="true">{icon}</span>
                <div className="tool-copy">
                    <h2 id={`tool-${id}-title`}>{title}</h2>
                    {text && <p>{text}</p>}
                </div>
            </div>
            {children}
        </section>
    );
}
