import { defineAffix } from '../defineAffix.ts';

/** How long it lasts after a dodge, in seconds. */
const READIED = 1.5;

/**
 * Rhythm: rewards dodging, and then hitting at once. Every hit of skills used after the dodge gets it
 * while it lasts, and the client predicts them. Values are in percent.
 */
export const ofTheSidestep = defineAffix({
    name: 'of the Sidestep',
    kind: 'suffix',
    family: 'sidestep',
    rollsOn: { feet: 'any', hooves: 'any', legs: 'any', hands: 'any', weapon: 'any' },
    tiers: [{ level: 1, min: 25, max: 25 }],
    afterDodge: {
        text: `Gain {stat} for ${READIED} s after dodging.`,
        seconds: READIED,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
