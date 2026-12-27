import { expect, it } from 'vitest';
import { getDrift, getSideways } from './drift.ts';

const way = { seconds: 0.35, reach: 12 };

it('sets off as fast as whoever fired it, stays close to its way, and ends on it', () => {
    const speed = 7;
    const at = (part: number) => getDrift(speed, { ...way, part });
    expect(at(0).aside).toBe(0);
    expect(at(0.01).aside / (0.01 * way.seconds)).toBeCloseTo(speed, 0);
    const all = Array.from({ length: 101 }, (_, index) => at(index / 100).aside);
    expect(Math.max(...all)).toBeLessThan(0.4);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(at(1).aside).toBe(0);
    expect(at(1).turn).toBeCloseTo(0);
    // Also past its end, where it only fades.
    expect(at(1.2).aside).toBe(0);
});

it('points where it goes', () => {
    const step = 1e-4;
    for (const part of [0, 0.2, 0.5, 0.9]) {
        const [one, next] = [part, part + step].map((now) => getDrift(-7, { ...way, part: now }));
        const slope = (next!.aside - one!.aside) / (step * way.reach);
        expect(Math.tan(one!.turn)).toBeCloseTo(slope, 2);
    }
});

it('is only what goes sideways', () => {
    expect(getSideways({ x: 5, y: 0 }, 0)).toBeCloseTo(0);
    // East is to the right of whoever looks north, which is up on the screen and so below 0.
    expect(getSideways({ x: 5, y: 0 }, -Math.PI / 2)).toBeCloseTo(5);
});
