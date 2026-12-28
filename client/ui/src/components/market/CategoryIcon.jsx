import {
    EllipsisHorizontalIcon, FilmIcon, FireIcon, PhotoIcon, PlayIcon, PuzzlePieceIcon, RectangleStackIcon, TagIcon, TvIcon, VideoCameraIcon, WrenchIcon
} from '@heroicons/react/20/solid';

const icons = {
    all: RectangleStackIcon,
    media: FilmIcon,
    iptv: TvIcon,
    streaming: PlayIcon,
    games: PuzzlePieceIcon,
    casting: VideoCameraIcon,
    home: PhotoIcon,
    tools: WrenchIcon,
    tizenforge: FireIcon,
    other: EllipsisHorizontalIcon
};

/** The catalog can add categories that this version does not know: those get a tag in the catalog's color. */
export default function CategoryIcon({ id, color }) {
    const Icon = Object.prototype.hasOwnProperty.call(icons, id) ? icons[id] : TagIcon;
    return (
        <span className="market-category-icon" aria-hidden="true" style={color ? { backgroundColor: color } : undefined}>
            <Icon />
        </span>
    );
}
