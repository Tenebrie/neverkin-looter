import { defineAffix } from '../../sim/api.ts';

// Charge: spell power. Lingering and Wide wait for stats of how long effects last and how large
// areas are.

export const charged = defineAffix({
    name: 'Charged',
    kind: 'prefix',
    family: 'charge',
    rollsOn: ['weapon', 'head'],
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ spellPower: value }),
});
