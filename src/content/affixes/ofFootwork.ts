import { defineAffix } from '../defineAffix.ts';

/** Skills slow their user down less. Values are the percent of that slowdown that is gone, which add up. */
export const ofFootwork = defineAffix({
    name: 'of Footwork',
    kind: 'suffix',
    family: 'footwork',
    rollsOn: { feet: 'any', hooves: 'any' },
    tiers: [{ level: 1, min: 5, max: 15 }],
    stats: (value) => ({ castSlowReduced: value / 100 }),
});
