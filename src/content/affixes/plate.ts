import { defineAffix } from '../../sim/api.ts';

// Plate: armor, alone or with a little else. Oilskin waits for a way to roll which resistance.

const rollsOn = ['torso', 'legs', 'back', 'hands', 'feet', 'hooves'];

export const riveted = defineAffix({
    name: 'Riveted',
    kind: 'prefix',
    family: 'plate',
    rollsOn,
    tiers: [{ level: 1, min: 4, max: 6 }],
    stats: (value) => ({ armor: value }),
});

export const padded = defineAffix({
    name: 'Padded',
    kind: 'prefix',
    family: 'plate',
    rollsOn,
    tiers: [{ level: 1, min: 3, max: 3 }],
    stats: (value) => ({ armor: value, health: 10 }),
});
