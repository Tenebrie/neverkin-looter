// What `npm run moves:measure` works out from where the parts of a body were in every frame: how fast each goes, what
// starts and settles first, how long the parts of a move take, and whether feet that stand on the ground slide on it.

/** A place in the world, in metres, with `y` up. */
export type Place = readonly [x: number, y: number, z: number];

/** Where one part was in every frame, from the first one on. */
export type Track = readonly Place[];

/**
 * How high the lowest spot of a foot is in a frame, how high that same spot was in the frame before, and how far it has
 * gone along the ground since.
 */
export interface Tread {
    low: number;
    before: number;
    slid: number;
}

/** A foot this low is close to the ground, and this low it stands there, in metres. */
export const NEAR_GROUND = 0.05;
export const ON_GROUND = 0.012;
/** A foot close to the ground slides if it is faster than this, in metres a second. */
export const SLIDES = 0.2;

/** A part is on its way from this share of its top speed on, and moves at all from this many metres a second on. */
const UNDER_WAY = { share: 0.1, least: 0.12 };
/** A strike is as long as the hand or the tip of the weapon goes at least at this share of its top speed. */
const STRIKING = 0.3;
/** Before a strike, something is held if it is slower than this share of that. */
const HELD = 0.12;

const getFar = ([ax, ay, az]: Place, [bx, by, bz]: Place) => Math.hypot(ax - bx, ay - by, az - bz);

/** How fast a part was in every frame, in metres a second. The first one is as fast as the second. */
export function getSpeeds(track: Track, step: number): number[] {
    const speeds = track.slice(1).map((at, index) => getFar(at, track[index] ?? at) / step);
    return track.length > 1 ? [speeds[0] ?? 0, ...speeds] : track.map(() => 0);
}

/** Takes away from each place where the body was, so that only what a part does by itself is left. */
export const getOwn = (track: Track, body: Track): Track =>
    track.map(([x, y, z], index): Place => {
        const [ofX, , ofZ] = body[index] ?? [0, 0, 0];
        return [x - ofX, y, z - ofZ];
    });

export interface PartNumbers {
    /** Top speed in metres a second, and when, in seconds. */
    top: number;
    topAt: number;
    /** When it sets off and when it has come to rest, or nothing if it never moves. */
    starts: number | undefined;
    settles: number | undefined;
}

/** `start` is the time of the first frame, in seconds, such as before a hit at 0. */
export function measurePart(track: Track, step: number, start = 0): PartNumbers {
    const speeds = getSpeeds(track, step);
    const top = Math.max(0, ...speeds);
    const least = Math.max(UNDER_WAY.least, top * UNDER_WAY.share);
    const getTime = (index: number) => (index < 0 ? undefined : start + index * step);
    return {
        top,
        topAt: getTime(speeds.indexOf(top)) ?? start,
        starts: getTime(speeds.findIndex((speed) => speed >= least)),
        settles: getTime(speeds.findLastIndex((speed) => speed >= least)),
    };
}

export interface Phases {
    /** How long each takes, in seconds. */
    windup: number;
    hold: number;
    strike: number;
    recovery: number;
    /** How far it goes on after the hit until it is slow again, in metres. */
    after: number;
}

/** Splits what leads a move, such as the tip of a weapon, into its parts. The hit is at 0. */
export function measurePhases(track: Track, step: number, start: number): Phases | undefined {
    const speeds = getSpeeds(track, step);
    const { starts, settles } = measurePart(track, step, start);
    if (starts === undefined || settles === undefined) return undefined;
    const toIndex = (time: number) => Math.round((time - start) / step);
    const hit = Math.min(speeds.length - 1, Math.max(0, toIndex(0)));
    const [first, last] = [toIndex(starts), toIndex(settles)];
    // Its fastest moment around the hit: a wind-up may be quick as well.
    const near = Math.round(0.12 / step);
    let peak = hit;
    for (let at = Math.max(first, hit - near); at <= Math.min(last, hit + near); at++)
        if ((speeds[at] ?? 0) > (speeds[peak] ?? 0)) peak = at;
    const top = speeds[peak] ?? 0;
    let [from, to] = [peak, peak];
    while (from > first && (speeds[from - 1] ?? 0) >= top * STRIKING) from--;
    while (to < last && (speeds[to + 1] ?? 0) >= top * STRIKING) to++;
    let held = from;
    while (held > first && (speeds[held - 1] ?? 0) >= top * HELD) held--;
    const isHeld = (index: number) => (speeds[index] ?? 0) < top * HELD;
    let still = held;
    while (still > first && isHeld(still - 1)) still--;
    const after = track
        .slice(Math.min(hit, to), to + 1)
        .reduce((sum, at, index, all) => sum + getFar(at, all[index - 1] ?? at), 0);
    return {
        windup: (still - first) * step,
        hold: (held - still) * step,
        strike: (to - held) * step,
        recovery: (last - to) * step,
        after,
    };
}

export interface TreadNumbers {
    /** For how much of the time it stands on the ground. */
    stands: number;
    /** How fast it slides while it stands, in metres a second: usually, and in the worst tenth of that time. */
    usual: number;
    worst: number;
    /** For how much of the time that it is close to the ground it slides. */
    slides: number;
    /** How far below the ground it gets, in metres. */
    deep: number;
}

/** How well a foot stands. `treads` has every frame. */
export function measureTreads(treads: readonly Tread[], step: number): TreadNumbers {
    const speeds = treads
        // One that has just come down hasn't stood yet.
        .filter(({ low, before }) => low < ON_GROUND && before < ON_GROUND)
        .map(({ slid }) => slid / step)
        .toSorted((a, b) => a - b);
    const pick = (share: number) => speeds[Math.floor(share * (speeds.length - 1))] ?? 0;
    const near = treads.filter(({ low }) => low < NEAR_GROUND);
    const sliding = near.filter(({ slid }) => slid / step > SLIDES);
    return {
        stands: speeds.length / Math.max(1, treads.length),
        usual: pick(0.5),
        worst: pick(0.9),
        slides: sliding.length / Math.max(1, near.length),
        deep: Math.max(0, ...treads.map(({ low }) => -low)),
    };
}
