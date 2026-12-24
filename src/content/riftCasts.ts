import type { Rng } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import { pick } from './randomPicks.ts';

export type Monster = keyof typeof actors;

interface Newcomer {
    kind: Monster;
    /** Whether it keeps away. Every cast has someone who does and someone who doesn't. */
    isRanged?: boolean;
    /** The rift level it was last seen at, if something took over from it. */
    until?: number;
}

/**
 * Who first shows up at each rift level: something new, and a variant of something known. They stay
 * from then on. Nobody new comes above the last of these, so far. The Brute and the Mender are meant for
 * levels 4 and 5.
 */
const NEWCOMERS: readonly (readonly Newcomer[])[] = [
    [
        { kind: 'runt', until: 1 },
        { kind: 'quillRat', isRanged: true },
    ],
    // The runts have grown up, which is not a new kind to learn.
    [{ kind: 'swarmRat' }, { kind: 'grunt' }, { kind: 'rimeling' }],
    [
        { kind: 'spitter', isRanged: true },
        { kind: 'emberSpitter', isRanged: true },
    ],
];

/** How many kinds live in one rift, so that a fight stays readable. */
const CAST_SIZE = 3;

/** The kinds that live in one rift. */
export interface Cast {
    /** Those that come at you. */
    melee: readonly [Monster, ...Monster[]];
    ranged: readonly [Monster, ...Monster[]];
}

const isFilled = <T>(list: readonly T[]): list is readonly [T, ...T[]] => list.length > 0;

/** Every way to choose this many of a list, in its order. */
function choose<T>(list: readonly T[], count: number): T[][] {
    if (count === 0) return [[]];
    return list.flatMap((first, index) =>
        choose(list.slice(index + 1), count - 1).map((rest) => [first, ...rest]),
    );
}

/** Whether someone shows up at this level who isn't in any rift below. */
export const isAnyoneNew = (level: number): boolean => level <= NEWCOMERS.length;

/** Every cast that a rift of this level can have. Where someone is new, they are always among them. */
export function getCasts(level: number): Cast[] {
    const known = NEWCOMERS.slice(0, level)
        .flat()
        .filter(({ until = Infinity }) => level <= until);
    const latest = NEWCOMERS[level - 1];
    return choose(known, Math.min(CAST_SIZE, known.length)).flatMap((chosen) => {
        const kindsOf = (ranged: boolean) =>
            chosen.filter(({ isRanged = false }) => isRanged === ranged).map(({ kind }) => kind);
        const [melee, ranged] = [kindsOf(false), kindsOf(true)];
        const hasNews =
            !latest || chosen.some((one) => latest.includes(one) && one.kind !== 'swarmRat');
        // Alone in front, the swarm would be in nearly every pack.
        const hasFighter = melee.some((kind) => kind !== 'swarmRat');
        return hasNews && hasFighter && isFilled(melee) && isFilled(ranged)
            ? [{ melee, ranged }]
            : [];
    });
}

/** Who lives in a rift of this level this time. */
export function rollCast(rng: Rng, level: number): Cast {
    const casts = getCasts(level);
    if (!isFilled(casts)) throw new Error(`Nobody lives in a rift of level ${level}`);
    return pick(rng, casts);
}
