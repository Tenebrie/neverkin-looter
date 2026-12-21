import { defineAffix } from '../../sim/api.ts';

/** How long after a dodge the next hit is readied, in seconds. */
const READIED = 1.5;

/**
 * Rhythm: rewards dodging, and then hitting at once. The first hit of a skill used after the dodge
 * gets it, and the client predicts it. Values are in percent.
 */
export const ofTheSidestep = defineAffix({
    name: 'of the Sidestep',
    kind: 'suffix',
    family: 'sidestep',
    rollsOn: ['feet', 'hooves', 'legs', 'hands', 'weapon'],
    tiers: [{ level: 1, min: 25, max: 25 }],
    afterDodge: {
        text: `The next hit within ${READIED} s of a dodge`,
        seconds: READIED,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
