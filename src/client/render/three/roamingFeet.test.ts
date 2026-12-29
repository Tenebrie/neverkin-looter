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
/** Someone who turns half around in a tick takes a foot along by so much in a frame, in metres. One that is pushed goes further. */
const LEAP = 0.5;
const SECONDS = 10;

beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0.3));
afterEach(() => void vi.restoreAllMocks());

/** Each trouble alone for one walk, as those are quickly told apart, and three walks with all of them at once. */
const CASES: readonly { what: string; troubles: readonly Trouble[]; seeds: readonly number[] }[] = [
    { what: 'nothing', troubles: [], seeds: [1] },
    ...TROUBLES.map((trouble) => ({ what: trouble, troubles: [trouble], seeds: [1] })),
    { what: 'everything at once', troubles: TROUBLES, seeds: [1, 2, 3] },
];

it.each(WALKERS.flatMap((walker) => CASES.map((one) => ({ ...walker, ...one }))))(
    'has the feet of a $name land in time, whatever happens: $what',
    ({ name, inAir, troubles, seeds }) => {
        for (const seed of seeds) {
            const frames = roam(seed, SECONDS, troubles);
            const worst = findWorst(frames, follow(name, frames));
            expect(worst.inAir, `in the air, ${seed}`).toBeLessThan(inAir);
            expect(worst.backwards, `backwards, ${seed}`).toBeLessThan(MOMENT);
            expect(worst.stretched, `from its hip, ${seed}`).toBeLessThanOrEqual(1);
            expect(worst.leapt, `leapt, ${seed}`).toBeLessThan(LEAP);
        }
    },
);
