import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Trouble } from './testRoaming.ts';
import { findWorst, follow, roam, TROUBLES } from './testRoaming.ts';

// Whether feet keep their rhythm in play: one is either on the ground, or on its way to where it lands, and gets there in
// time. `birdFeet.test.ts` and `humanFeet.test.ts` are about even ways.

/**
 * For how long a foot is in the air at most, in seconds, by who it is: one step, in a run or the slowest walk. Those of people
 * leave over their toes, which counts as well. After turning back, a foot may go the old way for a moment.
 */
const WALKERS = [
    { name: 'birdDancer', inAir: 0.32 },
    { name: 'birdWarden', inAir: 0.32 },
    { name: 'witch', inAir: 0.42 },
    { name: 'humanWardenMan', inAir: 0.42 },
] as const;
const MOMENT = 0.1;
const SEEDS = [1, 2, 3];
const SECONDS = 10;

beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0.3));
afterEach(() => void vi.restoreAllMocks());

const CASES: readonly (readonly [string, readonly Trouble[]])[] = [
    ['nothing', []],
    ...TROUBLES.map((trouble) => [trouble, [trouble]] as const),
    ['everything at once', TROUBLES],
];

it.each(
    WALKERS.flatMap((walker) => CASES.map(([what, troubles]) => ({ ...walker, what, troubles }))),
)('has the feet of a $name land in time, whatever happens: $what', ({ name, inAir, troubles }) => {
    for (const seed of SEEDS) {
        const frames = roam(seed, SECONDS, troubles);
        const worst = findWorst(frames, follow(name, frames));
        expect(worst.inAir, `in the air, ${seed}`).toBeLessThan(inAir);
        expect(worst.backwards, `backwards, ${seed}`).toBeLessThan(MOMENT);
        expect(worst.stretched, `from its hip, ${seed}`).toBeLessThanOrEqual(1);
    }
});
