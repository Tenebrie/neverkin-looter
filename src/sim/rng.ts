/** Plain data, so it can be stored in and replayed from simulation state. */
export interface Rng {
    state: number;
}

export function createRng(seed: number): Rng {
    return { state: seed >>> 0 };
}

/** Advances the generator and returns a float in [0, 1). Algorithm: mulberry32. */
export function getNextFloat(rng: Rng): number {
    rng.state = (rng.state + 0x6d2b79f5) >>> 0;
    let t = rng.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

/** A whole number from `low` to `high`, both included. */
export function getRandomInt(rng: Rng, low: number, high: number): number {
    return low + Math.floor(getNextFloat(rng) * (high - low + 1));
}

/**
 * A float in [0, 1) that looks random, but is always the same for the same numbers. Client and server can both work it out,
 * in any order. What this returned can be one of them, as fractions count in full.
 */
export function hashToFloat(...values: readonly number[]): number {
    let hash = 0x9e3779b9;
    for (const value of values) {
        const whole = Number.isInteger(value) ? value : Math.floor(value * 2 ** 32);
        hash = Math.imul(hash ^ whole, 0x85ebca6b);
        hash ^= hash >>> 13;
        hash = Math.imul(hash, 0xc2b2ae35);
        hash ^= hash >>> 16;
    }
    return (hash >>> 0) / 2 ** 32;
}

/** The same as a whole number, for whatever is hashed again or sent to others, as messages round fractions. */
export const hashToInt = (...values: readonly number[]): number =>
    Math.floor(hashToFloat(...values) * 2 ** 31);
