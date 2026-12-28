import { expect, it } from 'vitest';
import { createHills } from './floorNoise.ts';

const BUMPS = 6;
const createSteps = () => {
    let next = 0;
    return () => (next += 0.37) % 1;
};

it('goes on at the other side where it ends, so that it can repeat without a seam', () => {
    const hills = createHills(BUMPS, createSteps());
    for (const along of [0.05, 0.31, 0.77]) {
        expect(hills(0.999999, along)).toBeCloseTo(hills(0, along), 3);
        expect(hills(along, 0.999999)).toBeCloseTo(hills(along, 0), 3);
    }
});

it('is uneven around zero, without jumps', () => {
    const hills = createHills(BUMPS, createSteps());
    const row = Array.from({ length: 600 }, (_, i) => hills(i / 600, 0.43));
    const jumps = row.slice(1).map((height, i) => Math.abs(height - (row[i] ?? 0)));
    expect(Math.max(...row)).toBeGreaterThan(0.1);
    expect(Math.min(...row)).toBeLessThan(-0.1);
    expect(Math.max(...jumps)).toBeLessThan(0.03);
});
