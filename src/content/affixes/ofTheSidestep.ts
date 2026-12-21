import { defineAffix } from '../../sim/api.ts';

/** How long after a dodge the next hit is readied, in seconds. */
const READIED = 1.5;

/** Rhythm: rewards dodging, and then hitting at once. Values are in percent. */
export const ofTheSidestep = defineAffix({
    name: 'of the Sidestep',
    kind: 'suffix',
    family: 'sidestep',
    rollsOn: ['feet', 'hooves', 'legs', 'hands', 'weapon'],
    tiers: [{ level: 1, min: 25, max: 25 }],
    when: {
        text: `The next hit within ${READIED} s of a dodge`,
        holds: ({ sinceDodge }) => sinceDodge <= READIED,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
