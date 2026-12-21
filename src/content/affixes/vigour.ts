import { defineAffix } from '../../sim/api.ts';

// Vigour: health, or less of it and regeneration.

const rollsOn = ['torso', 'legs', 'back', 'waist'];

export const hale = defineAffix({
    name: 'Hale',
    kind: 'prefix',
    family: 'vigour',
    rollsOn,
    tiers: [{ level: 1, min: 12, max: 18 }],
    stats: (value) => ({ health: value }),
});

export const stubborn = defineAffix({
    name: 'Stubborn',
    kind: 'prefix',
    family: 'vigour',
    rollsOn,
    tiers: [{ level: 1, min: 8, max: 8 }],
    stats: (value) => ({ health: value, regeneration: 0.3 }),
});
