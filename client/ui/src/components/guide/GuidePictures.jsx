import GuideVisual from './GuideVisual.jsx';
import { findPhotos } from './photos.js';

/** The photos of a step, one below the other, or its drawing. The text above them already says what they show. */
export default function GuidePictures({ photos, visual }) {
    const found = findPhotos(photos);
    if (!found.length) return visual ? <GuideVisual name={visual} /> : null;
    return found.map(({ name, url }) => <img key={name} className="guide-photo" src={url} alt="" loading="lazy" />);
}
