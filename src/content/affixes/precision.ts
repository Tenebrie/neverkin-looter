import { defineAffix } from '../../sim/api.ts';

// Precision: critical hits, more often or harder. Values are in percent.

const rollsOn = ['weapon', 'hands', 'head'];

export const keen = defineAffix({
    name: 'Keen',
    kind: 'prefix',
    family: 'precision',
    rollsOn,
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ precision: value / 100 }),
});

export const cruel = defineAffix({
    name: 'Cruel',
    kind: 'prefix',
    family: 'precision',
    rollsOn,
    tiers: [{ level: 1, min: 15, max: 25 }],
    stats: (value) => ({ ferocity: value / 100 }),
});

export const measured = defineAffix({
    name: 'Measured',
    kind: 'prefix',
    family: 'precision',
    rollsOn,
    tiers: [{ level: 1, min: 10, max: 10 }],
    stats: (value) => ({ precision: 0.02, ferocity: value / 100 }),
});
