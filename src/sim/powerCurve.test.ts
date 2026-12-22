import { expect, it } from 'vitest';
import { getPowerFactor } from './powerCurve.ts';

it('doubles power every 10 levels, from 1 at level 1', () => {
    expect(getPowerFactor(1)).toBe(1);
    expect(getPowerFactor(2)).toBeCloseTo(1.072, 3);
    expect(getPowerFactor(11)).toBe(2);
    expect(getPowerFactor(21)).toBe(4);
});
