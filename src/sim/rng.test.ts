import { describe, expect, it } from 'vitest';
import { createRng, getNextFloat, hashToFloat } from './rng.ts';

const take = (seed: number, count: number) => {
    const rng = createRng(seed);
    return Array.from({ length: count }, () => getNextFloat(rng));
};

describe('rng', () => {
    it('repeats the same sequence for the same seed', () => {
        expect(take(42, 100)).toEqual(take(42, 100));
    });

    it('gives different sequences for different seeds', () => {
        expect(take(1, 10)).not.toEqual(take(2, 10));
    });

    it('continues identically from copied state', () => {
        const rng = createRng(7);
        getNextFloat(rng);
        const copy = { ...rng };
        expect(getNextFloat(copy)).toBe(getNextFloat(rng));
    });

    it('stays in [0, 1) and is roughly uniform', () => {
        const values = take(123, 10_000);
        expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
        const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
        expect(mean).toBeCloseTo(0.5, 1);
    });
});

it('hashes are spread evenly, and the same for the same numbers', () => {
    const count = 20_000;
    const values = Array.from({ length: count }, (_, i) => hashToFloat(i, 7, 0));
    for (const limit of [0.05, 0.5, 0.95]) {
        const share = values.filter((value) => value < limit).length / count;
        expect(Math.abs(share - limit)).toBeLessThan(0.01);
    }
    expect(hashToFloat(3, 7, 0)).toBe(values[3]);
    expect(hashToFloat(3, 7, 1)).not.toBe(values[3]);
});

it('tells fractions apart, such as another hash', () => {
    const values = Array.from({ length: 100 }, (_, i) => hashToFloat(hashToFloat(i), 1));
    expect(new Set(values).size).toBe(100);
});
