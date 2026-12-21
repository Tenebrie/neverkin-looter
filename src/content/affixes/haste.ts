import { defineAffix } from '../../sim/api.ts';

// Haste: skills used faster. Restless waits for a fact of how long its wearer has been fighting.

export const brisk = defineAffix({
    name: 'Brisk',
    kind: 'prefix',
    family: 'haste',
    rollsOn: ['hands', 'weapon'],
    tiers: [{ level: 1, min: 5, max: 8 }],
    stats: (value) => ({ haste: value / 100 }),
});
