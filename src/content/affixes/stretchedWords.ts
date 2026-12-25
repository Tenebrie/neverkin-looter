import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Stretched words: they give nothing themselves, but bend what a word means for everything else that uses it.

const stretched = { kind: 'suffix', family: 'stretched' } as const satisfies AffixFamily;

/** Values are in tenths of a second. Several add up. */
export const ofTemporalDilation = defineAffix({
    ...stretched,
    name: 'of Temporal Dilation',
    rollsOn: { head: 'any', waist: 'any', hands: 'any' },
    tiers: [
        { level: 1, min: 5, max: 5 },
        { level: 6, min: 5, max: 10 },
    ],
    stats: (value) => ({ recentlyLonger: value / 10 }),
});

/** Values are in tenths of a second. Several add up. */
export const ofTheLateHare = defineAffix({
    ...stretched,
    name: 'of the Late Hare',
    rollsOn: { feet: 'any', hooves: 'any' },
    tiers: [
        { level: 1, min: 10, max: 10 },
        { level: 6, min: 10, max: 15 },
    ],
    stats: (value) => ({ stationaryLonger: value / 10 }),
});

/** Too slow to notice a scratch. Values are the percent of health that may be missing, of which the best counts. */
export const ofSlowUptake = defineAffix({
    ...stretched,
    name: 'of Slow Uptake',
    rollsOn: { head: 'any', torso: 'any', back: 'any' },
    tiers: [
        { level: 1, min: 5, max: 5 },
        { level: 6, min: 6, max: 10 },
    ],
    stats: (value) => ({ fullHealthMargin: value / 100 }),
});

/** Values are the percent by which low health begins earlier, of which the best counts. */
export const ofDelicateFrame = defineAffix({
    ...stretched,
    name: 'of Delicate Frame',
    rollsOn: { torso: 'any', legs: 'any', waist: 'any' },
    tiers: [
        { level: 1, min: 15, max: 15 },
        { level: 6, min: 16, max: 25 },
    ],
    stats: (value) => ({ lowHealthMargin: value / 100 }),
});
