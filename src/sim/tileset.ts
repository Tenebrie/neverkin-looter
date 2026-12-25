// How a dungeon looks. Plain data, which the simulation ignores: the renderer turns it into walls and
// ground, so a new place needs only a definition and its model files.

import type { Ambience } from './ambiences.ts';
import type { Surface } from './surfaces.ts';

/** A kind of wall, made elsewhere like a `FileModel`, with its front at z = 0 facing +z. */
export interface WallPieceDef {
    /** In `public/models`, without `.glb`. */
    file: string;
    /** How likely it is, against the other pieces that fit. */
    weight: number;
    /** How many cells in a row it covers. 1 unless told. */
    cells?: number;
    /**
     * For striking ones that aren't to be seen twice at once: how far apart two of them are at least,
     * in world units. The others are common, and there has to be one that covers a single cell
     * on any side, in rows of any length.
     */
    apart?: number;
    /** Only on walls that face south, towards the camera, because its details are lost on others. */
    facesCamera?: boolean;
    /** How many of them may stand next to each other. Any number unless told. */
    inRow?: number;
}

export interface WallsDef {
    pieces: readonly WallPieceDef[];
    /**
     * How often a common piece is followed by another of its kind, from 0 to 1, on top of chance. More
     * makes longer stretches of the same wall.
     */
    repeat?: number;
    /** What lies behind them, fading into the dark: at the edge and further back. */
    top: { edge: number; back: number };
    /** What walls show of themselves where no light reaches them. */
    shade: number;
}

/** Stones in rows. Each has a shade between the two colours. */
interface Paving {
    width: number;
    depth: number;
    colors: readonly [number, number];
}

/** Something that is only here and there. */
interface Scattered {
    color: number;
    /** About how much of the ground has it, from 0 to 1. */
    share: number;
}

export interface GroundDef {
    /** What steps on it sound like. */
    surface: Surface;
    slabs: Paving;
    /** Smaller stones, in place of some of the slabs. */
    cobbles?: Paving & Pick<Scattered, 'share'>;
    /** Rails sunk into the ground, `gauge` apart. `share` is that of the places where some could lie. */
    tracks?: Scattered & { gauge: number };
    /** Worn paint that follows the walls, this far from them. */
    line?: Scattered & { fromWall: number };
    /** What grows where the walls meet the ground, more of it the further from the entrance. */
    growth?: { color: number; glow: number };
    /** How much of it is wet and mirrors the lamps, from 0 to 1. */
    wet?: number;
}

export interface TilesetDef {
    /** What it sounds like when nothing happens. Silent if missing. */
    ambience?: Ambience;
    walls: WallsDef;
    ground: GroundDef;
    /** What stands around, as keys into `Content.props`. For whoever generates a dungeon. */
    props: {
        /** Each room has one kind. */
        pillars: readonly [string, ...string[]];
        /** Stand where the way to the end goes on. */
        wayLamp: string;
        /** Stand where a side room is. */
        sideLamp: string;
        /** What shines in corners. */
        growth: string;
        /** Lie in the other corners. */
        corners: readonly [string, ...string[]];
    };
}
