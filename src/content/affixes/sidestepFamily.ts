import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Sidestep: rewards dodging, and then hitting at once. Every hit of skills used after the dodge gets it while
// it lasts, and the client predicts them.

/** How long it lasts after a dodge, in seconds. */
const READIED = 2;

const sidestep = {
    kind: 'suffix',
    family: 'sidestep',
    rollsOn: { feet: 'any', hooves: 'any', legs: 'any', hands: 'any', weapon: 'any' },
    grows: true,
} as const satisfies AffixFamily;
const after = { text: `{stat} for ${READIED} s after dodging`, seconds: READIED } as const;

export const ofTheSidestep = defineAffix({
    ...sidestep,
    name: 'of the Sidestep',
    tiers: [{ level: 1, min: 6, max: 9 }],
    afterDodge: { ...after, stats: (value) => ({ might: value }) },
});

export const ofThePirouette = defineAffix({
    ...sidestep,
    name: 'of the Pirouette',
    tiers: [{ level: 1, min: 4, max: 6 }],
    afterDodge: { ...after, stats: (value) => ({ precision: value }) },
});

export const ofTheBananaPeel = defineAffix({
    ...sidestep,
    name: 'of the Banana Peel',
    tiers: [{ level: 1, min: 12, max: 18 }],
    afterDodge: { ...after, stats: (value) => ({ ferocity: value }) },
});
