import { expect, it } from 'vitest';
import { createScale } from './chartScale.ts';

it('starts at 0 and has room for the largest value, at round numbers', () => {
    const { place, ticks } = createScale('linear', [3, 47]);
    expect(ticks).toEqual([0, 10, 20, 30, 40, 50]);
    expect(place(0)).toBe(0);
    expect(place(47)).toBeLessThan(1);
    expect(createScale('linear', [0]).place(0)).toBe(0);
});

it('puts twice as much always the same distance further up on a log scale', () => {
    const { place, ticks } = createScale('log', [12, 900]);
    expect(ticks).toEqual([20, 50, 100, 200, 500]);
    expect(place(40) - place(20)).toBeCloseTo(place(400) - place(200));
    expect(place(12)).toBeGreaterThan(0);
    expect(place(900)).toBeLessThan(1);
});
