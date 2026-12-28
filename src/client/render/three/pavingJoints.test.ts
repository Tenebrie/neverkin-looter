import { describe, expect, it } from 'vitest';
import { createCrossingFinder, getSlabShade, hashAsShaders } from './pavingJoints.ts';

/** Slabs in straight rows, 2 wide and 1 deep. */
const STRAIGHT = { width: 2, depth: 1, colors: [0x000000, 0xffffff], stagger: 0 } as const;

describe('the joints of a floor', () => {
    it('are found where the way first crosses one, and say which way they go', () => {
        const find = createCrossingFinder(STRAIGHT);
        expect(find({ x: 0.5, y: 0.5 }, { x: 0.5, y: 1.5 })).toMatchObject({
            at: { x: 0.5, y: 1 },
            along: { x: 1, y: 0 },
        });
        expect(find({ x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 })).toMatchObject({
            at: { x: 0, y: 0.5 },
            along: { x: 0, y: 1 },
        });
        // Through the end of the slab first, and then into the next row.
        expect(find({ x: 1.8, y: 0.5 }, { x: 2.8, y: 1.3 })?.at.x).toBeCloseTo(2);
    });

    it('are none within a slab', () => {
        const find = createCrossingFinder(STRAIGHT);
        expect(find({ x: 0.2, y: 0.2 }, { x: 1.8, y: 0.8 })).toBeUndefined();
    });

    it('move from row to row where the rows are staggered', () => {
        const find = createCrossingFinder({ ...STRAIGHT, stagger: 0.7 });
        const ends = [0, 1, 2, 3].map((row) => {
            const { x = 0 } = find({ x: 100, y: row + 0.5 }, { x: 102, y: row + 0.5 })?.at ?? {};
            return x.toFixed(3);
        });
        expect(new Set(ends).size).toBe(4);
    });
});

it('gives each slab one shade', () => {
    const shades = [0.1, 1, 1.9].map((x) => getSlabShade(STRAIGHT, { x, y: 0.5 }));
    expect(new Set(shades).size).toBe(1);
    expect(getSlabShade(STRAIGHT, { x: 2.1, y: 0.5 })).not.toBe(shades[0]);
});

it('hashes as shaders do', () => {
    // Worked out by hand from the steps of `hash` in three.js, with whole numbers of any size.
    const hashSlowly = (seed: number) => {
        const wrap = (value: bigint) => value & 0xffffffffn;
        const state = wrap(BigInt(seed) * 747796405n + 2891336453n);
        const word = wrap(((state >> ((state >> 28n) + 4n)) ^ state) * 277803737n);
        return Number((word >> 22n) ^ word) / 2 ** 32;
    };
    for (const seed of [0, 1, 500, 1013, 9000, 66_057])
        expect(hashAsShaders(seed)).toBe(hashSlowly(seed));
});
