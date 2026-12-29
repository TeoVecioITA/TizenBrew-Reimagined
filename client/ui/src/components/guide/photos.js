// The photos of the real TV: src/assets/guide/<name>.webp. Until a photo is there, the step shows its drawing.
const files = import.meta.glob('../../assets/guide/*.webp', { eager: true, query: '?url', import: 'default' });

export function findPhotos(names = []) {
    return names.map(name => ({ name, url: files[`../../assets/guide/${name}.webp`] })).filter(photo => photo.url);
}
