import { expect, it } from 'vitest';
import { getAreaWeight, WEIGHTS } from './strikeWeights.ts';

it('weighs more the more ground is hit, and no more than the most', () => {
    const weights = [0.5, 1.3, 1.8, 2.2, 3.2, 5.5, 20].map(getAreaWeight);
    expect(weights).toEqual(weights.toSorted((a, b) => a - b));
    expect(getAreaWeight(20)).toBe(getAreaWeight(50));
});

it('keeps small ones light, and those of bosses far above everyone else', () => {
    expect(getAreaWeight(1)).toBeLessThan(WEIGHTS.blow);
    expect(getAreaWeight(5.5)).toBeGreaterThan(getAreaWeight(2.2) * 1.4);
});
