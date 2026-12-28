import { defineAffix } from '../defineAffix.ts';

/**
 * Fortitude: resistances that hold for longer. It multiplies them, so it is worth more the more of them someone
 * has, and nothing without any. Values are in percent.
 */
export const stubborn = defineAffix({
    name: 'Stubborn',
    kind: 'prefix',
    family: 'fortitude',
    rollsOn: { torso: 'any', waist: 'any', legs: 'any', back: 'any' },
    tiers: [
        { level: 1, min: 40, max: 60 },
        { level: 6, min: 61, max: 90 },
    ],
    stats: (value) => ({ fortitude: value / 100 }),
});
