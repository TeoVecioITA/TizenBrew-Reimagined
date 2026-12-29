// Release notes. Only the parts that such a text needs, built as elements: nothing in it can become markup.
const inlinePattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^()\s]+\))/;

function inline(text) {
    return text.split(inlinePattern).map((part, index) => {
        if (index % 2 === 0) return part;
        if (part[0] === '*') return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
        if (part[0] === '`') return <code key={index}>{part.slice(1, -1)}</code>;
        const [, label, url] = /^\[([^\]]+)\]\(([^()\s]+)\)$/.exec(part);
        return /^https:\/\//.test(url) ? <a key={index} href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label;
    });
}

export default function Markdown({ text }) {
    const blocks = [];
    // Pictures, tables, HTML and drawn lines are left out.
    String(text).replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n').forEach(line => {
        const last = blocks[blocks.length - 1];
        const content = line.trim();
        if (/^(!\[|\||<|-{3,}$)/.test(content)) return;
        if (!content) {
            if (last && last.kind === 'text') blocks.push({ kind: 'gap' });
            return;
        }
        const heading = /^#{1,6}\s+(.*)/.exec(content);
        const item = /^(?:[-*+]|\d+\.)\s+(.*)/.exec(content);
        if (heading) blocks.push({ kind: 'heading', text: heading[1] });
        else if (item && last && last.kind === 'list') last.items.push(item[1]);
        else if (item) blocks.push({ kind: 'list', items: [item[1]] });
        else if (last && last.kind === 'list' && /^\s/.test(line)) last.items[last.items.length - 1] += ` ${content}`;
        else if (last && last.kind === 'text') last.text += ` ${content}`;
        else blocks.push({ kind: 'text', text: content });
    });

    return (
        <div className="notes" lang="en" dir="auto">
            {blocks.map((block, index) => (block.kind === 'heading' ? <h3 key={index}>{inline(block.text)}</h3>
                : block.kind === 'list' ? <ul key={index}>{block.items.map((item, number) => <li key={number}>{inline(item)}</li>)}</ul>
                    : block.kind === 'text' ? <p key={index}>{inline(block.text)}</p> : null))}
        </div>
    );
}
