import { expect, it } from 'vitest';
import { getDrift, getSideways } from './drift.ts';

const pace = 34;

it('is thrown along with whoever fired it, and back on its way where it hits', () => {
    for (const home of [3, 12]) {
        const at = (part: number) => getDrift(3.5, { pace, home, flown: part * home });
        const all = Array.from({ length: 101 }, (_, index) => at(index / 100).aside);
        expect(all[0]).toBe(0);
        // Far enough to be seen, but never far off.
        expect(Math.max(...all) / home).toBeGreaterThan(0.05);
        expect(Math.max(...all) / home).toBeLessThan(0.1);
        expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
        // Also beyond, where it flies on.
        for (const part of [1, 1.5]) {
            expect(at(part).aside).toBe(0);
            expect(at(part).turn).toBeCloseTo(0);
        }
    }
});

it('goes no further aside for whoever is very fast', () => {
    const at = (speed: number) => getDrift(speed, { pace, home: 12, flown: 4 }).aside;
    expect(at(50)).toBe(at(20));
    expect(at(-50)).toBe(-at(50));
});

it('points where it goes', () => {
    const step = 1e-4;
    for (const flown of [0, 2, 6, 11]) {
        const [one, next] = [flown, flown + step].map((now) =>
            getDrift(-3.5, { pace, home: 12, flown: now }),
        );
        expect(Math.tan(one!.turn)).toBeCloseTo((next!.aside - one!.aside) / step, 2);
    }
});

it('is only what goes sideways', () => {
    expect(getSideways({ x: 5, y: 0 }, 0)).toBeCloseTo(0);
    // East is to the right of whoever looks north, which is up on the screen and so below 0.
    expect(getSideways({ x: 5, y: 0 }, -Math.PI / 2)).toBeCloseTo(5);
});
