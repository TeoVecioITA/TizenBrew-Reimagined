import GuideVisual from './GuideVisual.jsx';
import { findPictures } from './pictures.js';

/** The pictures of a step, one below the other, or its simple drawing. The text above them already says what they show. */
export default function GuidePictures({ pictures, visual }) {
    const found = findPictures(pictures);
    if (!found.length) return visual ? <GuideVisual name={visual} /> : null;
    return found.map(({ name, url }) => <img key={name} className={`guide-picture ${name.startsWith('menu-') ? 'guide-picture-menu' : ''}`} src={url} alt="" loading="lazy" />);
}
