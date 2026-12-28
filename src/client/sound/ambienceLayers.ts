import type { Ambience, Hum } from '../../sim/ambiences.ts';

/**
 * What makes something louder or quieter as we walk, each from 0 to 1: how close the water is, how far away it
 * is, and how close we are to a rift's boss.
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
    grows?: {
        with: keyof Surroundings;
        /** How much quieter it is at 0, in dB. Between, it changes evenly to our ears. */ quieter: number;
    };
    /** Comes and goes by itself, once in this many seconds, down to nothing. */
    swells?: number;
}

/** What each place is made of. A mix as quiet as this is missed when it is gone rather than noticed. */
export const AMBIENCE_LAYERS: Readonly<Record<Ambience, readonly AmbienceLayer[]>> = {
    harbourTown: [
        { sound: 'ambience-lakeDock', loudness: -16 },
        {
            // At an edge the water is 40% as loud as it first was, and 20% away from it, as the user asked.
            ...{ sound: 'ambience-waterRipple', loudness: -20.9 },
            grows: { with: 'water', quieter: 3.5 },
        },
        // Against the hulls, only right at an edge.
        { sound: 'ambience-waterHull', loudness: -21.9, grows: { with: 'water', quieter: 24 } },
        { sound: 'ambience-crickets', loudness: -29, grows: { with: 'inland', quieter: 9 } },
    ],
    sunkenHarbour: [
        { sound: 'ambience-caveRumble', loudness: -13, grows: { with: 'depth', quieter: 8 } },
        { sound: 'ambience-caveDrips', loudness: -15, grows: { with: 'depth', quieter: 3 } },
        { sound: 'ambience-gustyWind', loudness: -17, swells: 47 },
        // The sea that never quite left.
        { sound: 'ambience-waterHull', loudness: -19, swells: 71 },
    ],
    // Indoors, so there is no wind, and the water is still. What is left are drops, and a building that settles.
    drownedMall: [
        { sound: 'ambience-caveDrips', loudness: -14 },
        { sound: 'ambience-caveRumble', loudness: -18, grows: { with: 'depth', quieter: 10 } },
        { sound: 'ambience-waterRipple', loudness: -23, swells: 59 },
        { sound: 'ambience-waterHull', loudness: -22, swells: 83 },
    ],
    // Dry, and quiet enough to hear every hit.
    trainingHall: [{ sound: 'ambience-caveRumble', loudness: -20 }],
};

/** What hums like what, how loud it is within `near` of its middle, and from how far away it is heard, in world units. */
export const HUMS: Readonly<
    Record<Hum, { sound: AmbienceLayer['sound']; loudness: number; near: number; reach: number }>
> = {
    fire: { sound: 'ambience-fireplace', loudness: -9.9, near: 2, reach: 12 },
    soup: { sound: 'ambience-boilingSoup', loudness: -9.9, near: 3.5, reach: 11 },
    machine: { sound: 'ambience-machineHum', loudness: -9, near: 4, reach: 15 },
};

/** Every loop there is, once. */
export const AMBIENCE_SOUNDS: readonly string[] = [
    ...new Set(
        [...Object.values(AMBIENCE_LAYERS).flat(), ...Object.values(HUMS)].map(
            ({ sound }) => sound,
        ),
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
        const less = grows ? grows.quieter * (1 - around[grows.with]) : 0;
        const swell = swells ? (1 - Math.cos((2 * Math.PI * time) / swells)) / 2 : 1;
        const share = swell * 10 ** (-less / 20);
        mix.set(sound, share < SILENT ? 0 : share * 10 ** (loudness / 20));
    }
    return mix;
}

/** How loud each hum is from here, from 0 up, by the name of its loop. Of several alike, the closest is heard. */
export function mixHums(distances: Iterable<readonly [Hum, number]>): Map<string, number> {
    const mix = new Map<string, number>();
    for (const [hum, distance] of distances) {
        const { sound, loudness, near, reach } = HUMS[hum];
        const share = Math.min(1, Math.max(0, (reach - distance) / (reach - near))) ** 2;
        const loud = share < SILENT ? 0 : share * 10 ** (loudness / 20);
        mix.set(sound, Math.max(mix.get(sound) ?? 0, loud));
    }
    return mix;
}
