import { createRng, getNextFloat } from '../../src/sim/rng.ts';

const { RANDOM_RUNS, RANDOM_SEED } = process.env;

/**
 * The seeds to test with: as many fixed ones as given, `RANDOM_RUNS` new ones, or only
 * `RANDOM_SEED`, to repeat a failure. Put the seed in the name of the test, so that a failure says it.
 */
export function getSeeds(fixed: number): number[] {
    if (RANDOM_SEED !== undefined) return [Number(RANDOM_SEED)];
    if (RANDOM_RUNS === undefined) return Array.from({ length: fixed }, (_, index) => index + 1);
    return Array.from({ length: Number(RANDOM_RUNS) }, () => Math.floor(Math.random() * 2 ** 32));
}

export type Dice = ReturnType<typeof createDice>;

/** Chance that is the same for the same seed. */
export function createDice(seed: number) {
    const rng = createRng(seed);
    /** A whole number from 0, below `sides`. */
    const roll = (sides: number) => Math.floor(getNextFloat(rng) * sides);
    return {
        roll,
        /** True once in so many times. */
        isOneIn: (times: number) => roll(times) === 0,
        pick: <Option>(options: readonly Option[]): Option | undefined =>
            options[roll(options.length)],
    };
}
