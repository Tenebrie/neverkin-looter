import { expect, it } from 'vitest';
import { getAreaWeight, getForce, WEIGHTS } from './strikeWeights.ts';

it('weighs more the more ground is hit, and no more than the most', () => {
    const weights = [0.5, 1.3, 1.8, 2.2, 3.2, 5.5, 20].map(getAreaWeight);
    expect(weights).toEqual(weights.toSorted((a, b) => a - b));
    expect(getAreaWeight(20)).toBe(getAreaWeight(50));
});

it('keeps small ones light, and those of bosses far above everyone else', () => {
    expect(getAreaWeight(1)).toBeLessThan(WEIGHTS.blow);
    expect(getAreaWeight(5.5)).toBeGreaterThan(getAreaWeight(2.2) * 1.4);
});

it('adds the same each time that strength grows by the same part, from the usual to the most', () => {
    expect(getForce(1)).toBe(0);
    // Not the values themselves, as they can be tuned.
    expect(getForce(1.2)).toBeGreaterThan(0);
    expect(getForce(1.44)).toBeCloseTo(getForce(1.2) * 2);
    expect(getForce(0)).toBe(0);
    expect(getForce(8)).toBeGreaterThan(1.2);
    expect(getForce(1000)).toBe(getForce(100));
});
