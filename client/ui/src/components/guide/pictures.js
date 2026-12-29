// The drawings made after a real TV: src/assets/guide/<name>.webp (npm run draw-guide). A step without one shows its simple drawing.
const files = import.meta.glob('../../assets/guide/*.webp', { eager: true, query: '?url', import: 'default' });

export function findPictures(names = []) {
    return names.map(name => ({ name, url: files[`../../assets/guide/${name}.webp`] })).filter(picture => picture.url);
}
