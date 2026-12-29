import type { Content } from './content.ts';
import type { Rift } from './rift.ts';

/**
 * The colours that the whole picture of a place leans towards, as a photographer would grade it. Elements, warnings and
 * neon keep their own. How dark or bright a colour here is makes no difference, only which one it is.
 */
export interface Mood {
    /** What the dark parts lean towards. */
    shade: number;
    /** What the bright parts lean towards. */
    light: number;
    /** How pure all colours are, where 1 is as they are, and 0 grey. */
    purity: number;
    /** How far apart dark and bright are, where 1 is as they are. */
    contrast: number;
    /**
     * What light the deepest shade has, such as that of a night sky, so that dark things keep their shape. Black for places whose
     * dark is dark. Unlike the others, how bright it is makes the difference.
     */
    sky?: number;
}

/** One of the moods that a place has. Each of its rifts is in one. */
export interface PlaceMood extends Mood {
    /** Goes before the name of the place, as in "Neon Wetfield". */
    name: string;
}

type Where = Pick<Rift, 'tileset' | 'mood'>;

const findTileset = ({ tilesets = {} }: Pick<Content, 'tilesets'>, { tileset = '' }: Where) =>
    Object.hasOwn(tilesets, tileset) ? tilesets[tileset] : undefined;

/** The mood that a rift is in: its own, or the first of its place, as in the gym and in worlds saved before there were any. */
export function getRiftMood(
    content: Pick<Content, 'tilesets'>,
    rift: Where,
): PlaceMood | undefined {
    const moods = findTileset(content, rift)?.moods ?? {};
    const { mood = '' } = rift;
    return Object.hasOwn(moods, mood) ? moods[mood] : Object.values(moods)[0];
}

/** Where a rift is, such as "Neon Wetfield". Undefined if its place has no name. */
export function nameRiftPlace(content: Pick<Content, 'tilesets'>, rift: Where): string | undefined {
    const name = findTileset(content, rift)?.name;
    return name && [getRiftMood(content, rift)?.name, name].filter(Boolean).join(' ');
}
