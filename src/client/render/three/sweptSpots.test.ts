import { expect, it } from 'vitest';
import type { SweptArea } from './sweptAreas.ts';
import { measureArea, pickSpotIn } from './sweptAreas.ts';

const theme = { hot: 1, main: 1, deep: 1 };
const weapon = { reach: 1, height: 1, passed: 0 };
const common = { x: 5, y: -2, facing: Math.PI / 2, radius: 4, theme, seed: 1, strength: 1 };
const slice: SweptArea = { ...common, arc: 1, way: 1, weapon };
const lane: SweptArea = { ...common, width: 1, way: 'ahead', weapon };
const circle: SweptArea = {
    ...{ ...common, way: 'out' },
    source: { behind: 0, apart: 0, height: 1, straight: 0 },
};
const spots = (area: SweptArea) => Array.from({ length: 200 }, () => pickSpotIn(area));

it('measures the ground that is hit', () => {
    expect(measureArea(slice)).toBeCloseTo(8);
    expect(measureArea(lane)).toBeCloseTo(4);
    expect(measureArea(circle)).toBeCloseTo(Math.PI * 16);
});

it('finds places on it and nowhere else', () => {
    for (const { x, y } of spots(slice)) {
        expect(Math.hypot(x - 5, y + 2)).toBeLessThanOrEqual(4);
        expect(Math.abs(Math.atan2(y + 2, x - 5) - Math.PI / 2)).toBeLessThanOrEqual(0.5001);
    }
    for (const { x, y } of spots(lane)) {
        expect(Math.abs(x - 5)).toBeLessThanOrEqual(0.5001);
        expect(y).toBeGreaterThanOrEqual(-2.001);
        expect(y).toBeLessThanOrEqual(2);
    }
    const all = spots(circle);
    for (const { x, y } of all) expect(Math.hypot(x - 5, y + 2)).toBeLessThanOrEqual(4);
    expect(all.some(({ y }) => y < -3) && all.some(({ y }) => y > -1)).toBe(true);
});
