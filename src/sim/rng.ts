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
