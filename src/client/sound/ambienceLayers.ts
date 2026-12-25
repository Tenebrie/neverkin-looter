import type { Ambience } from '../../sim/ambiences.ts';

/**
 * What makes something louder or quieter as we walk, each from 0 to 1: how much water is around us, how much
 * there isn't, and how close we are to a rift's boss.
 */
export interface Surroundings {
    water: number;
    inland: number;
    depth: number;
}

/** One loop of a place. Everything heard there is several of them. */
export interface AmbienceLayer {
    /** The name of its file, without the ending. */
    sound: `ambience-${string}`;
    /** In dB, where it is loudest. 0 is about as loud as a hit, but all the time. */
    loudness: number;
    /** What it grows with. Without it, it is the same everywhere. */
    grows?: { with: keyof Surroundings; /** What is left of it at 0, from 0 to 1. */ from: number };
    /** Comes and goes by itself, once in this many seconds, down to nothing. */
    swells?: number;
}

/** What each place is made of. A mix as quiet as this is missed when it is gone rather than noticed. */
export const AMBIENCE_LAYERS: Readonly<Record<Ambience, readonly AmbienceLayer[]>> = {
    harbourTown: [
        { sound: 'ambience-lakeDock', loudness: -16 },
        {
            ...{ sound: 'ambience-waterRipple', loudness: -13 },
            grows: { with: 'water', from: 0.12 },
        },
        // Against the hulls, only right at an edge.
        { sound: 'ambience-waterHull', loudness: -14, grows: { with: 'water', from: 0 } },
        { sound: 'ambience-crickets', loudness: -24, grows: { with: 'inland', from: 0.2 } },
    ],
    sunkenHarbour: [
        { sound: 'ambience-caveRumble', loudness: -13, grows: { with: 'depth', from: 0.4 } },
        { sound: 'ambience-caveDrips', loudness: -15, grows: { with: 'depth', from: 0.7 } },
        { sound: 'ambience-gustyWind', loudness: -17, swells: 47 },
        // The sea that never quite left.
        { sound: 'ambience-waterHull', loudness: -19, swells: 71 },
    ],
};

/** Every loop there is, once. */
export const AMBIENCE_SOUNDS: readonly string[] = [
    ...new Set(
        Object.values(AMBIENCE_LAYERS).flatMap((layers) => layers.map(({ sound }) => sound)),
    ),
];

/** Quieter than this isn't worth playing. */
const SILENT = 0.01;

/** How loud each loop of a place is now, from 0 up, by its name. `time` is in seconds. */
export function mixAmbience(
    layers: readonly AmbienceLayer[],
    around: Readonly<Surroundings>,
    time: number,
): Map<string, number> {
    const mix = new Map<string, number>();
    for (const { sound, loudness, grows, swells } of layers) {
        const grown = grows ? grows.from + (1 - grows.from) * around[grows.with] : 1;
        const swell = swells ? (1 - Math.cos((2 * Math.PI * time) / swells)) / 2 : 1;
        const share = grown * swell;
        mix.set(sound, share < SILENT ? 0 : share * 10 ** (loudness / 20));
    }
    return mix;
}
