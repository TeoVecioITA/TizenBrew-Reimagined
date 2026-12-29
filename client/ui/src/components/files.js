export function saveFile({ name, content }) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Resolves with null when the file is too large or cannot be read. */
export function readTextFile(file, maxSize) {
    return new Promise(resolve => {
        if (file.size > maxSize) {
            resolve(null);
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => resolve(null);
        reader.onload = () => resolve(reader.result);
        reader.readAsText(file);
    });
}
