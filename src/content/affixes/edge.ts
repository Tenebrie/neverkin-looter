import { defineAffix } from '../../sim/api.ts';

// Edge: attack damage on what strikes. Weighted and Serrated wait for stagger and bleeding
// build-up as stats.

export const honed = defineAffix({
    name: 'Honed',
    kind: 'prefix',
    family: 'edge',
    rollsOn: ['weapon', 'hands'],
    tiers: [{ level: 1, min: 2, max: 3 }],
    stats: (value) => ({ attackDamage: value }),
});
