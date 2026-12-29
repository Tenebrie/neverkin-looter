// How a dungeon looks. Plain data, which the simulation ignores: the renderer turns it into walls and
// ground, so a new place needs only a definition and its model files.

import type { Ambience } from './ambiences.ts';
import type { ModelLight } from './models.ts';
import type { PlaceMood } from './mood.ts';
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
    /** What it shines on the ground, from the `light` that its file marks. */
    light?: ModelLight;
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
    /** How far rows are pushed along at most, as a part of a stone. 0.7 unless told, and 0 for a grid of tiles. */
    stagger?: number;
}

/**
 * Still water, lower than the ground, which mirrors what stands around it. How deep it lies is up to the pieces that run
 * along it, which reach down to it. See `stillWater.ts`.
 */
export interface WaterDef {
    color: number;
    /** Leaves and scum that lie on it, more of them along its edges. */
    scum: Scattered;
    /** What runs along it wherever there is floor beside it, chosen as walls are. Fronts face the water. */
    edge: Pick<WallsDef, 'pieces' | 'repeat'>;
    /** The panes of the railing that stands on that: how high they begin and end, and how far behind its front. */
    glass: { color: number; bottom: number; top: number; behind: number };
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
    /** Some slabs are cut across, and their halves differ by this much in brightness, from 0 to 1. */
    cuts?: { share: number; contrast: number };
    /** Each slab is laid of so many planks, across those of the next. They differ by `contrast` in brightness, from 0 to 1. */
    planks?: { count: number; contrast: number };
    /**
     * Cloth on every cell beside a wall, so that it frames rooms and covers passages. A strip holds it down where it ends on
     * the floor, and stripes run along all of its edges, each as far from those as `at` says.
     */
    carpet?: {
        color: number;
        strip: { color: number; width: number };
        stripes?: { color: number; width: number; at: readonly number[] };
    };
    /** Large shards of slightly different brightness go over many slabs, about this wide. */
    shards?: { width: number; contrast: number };
    /** Darker slabs that follow the walls, up to this far from them. */
    border?: { color: number; width: number };
    /**
     * Still water along every wall on the left, as all of the place leans that way. It reaches about this far, and never more
     * than three cells. Only to be seen: one walks through it as if it weren't there.
     */
    flood?: { color: number; reach: number };
    /** What grows where the walls meet the ground, more of it the further from the entrance. */
    growth?: { color: number; glow: number };
    /** How much of it is wet and mirrors the lamps, from 0 to 1. */
    wet?: number;
}

/** A light that is everywhere. */
interface AirLight {
    color: number;
    /** How many times as strong as in all rifts. */
    strength: number;
}

export interface TilesetDef {
    /** What players call the place. Short, as the name of a mood goes before it. */
    name?: string;
    /** What it sounds like when nothing happens. Silent if missing. */
    ambience?: Ambience;
    /** What colours it can lean towards. Each rift there is in one of them. As they are if missing. */
    moods?: Readonly<Record<string, PlaceMood>>;
    /** Whether mist drifts through it. */
    isMisty?: boolean;
    walls: WallsDef;
    ground: GroundDef;
    /** Missing where no room has any. */
    water?: WaterDef;
    /** What light comes from everywhere, and from the lamp above everyone's own character. That of all rifts unless told. */
    air?: { ambient: AirLight; lamp: AirLight };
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
