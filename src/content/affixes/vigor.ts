import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Vigor: more health, or more of it back every second.

const vigor = {
    kind: 'prefix',
    family: 'vigor',
    rollsOn: { torso: 'any', legs: 'any', back: 'any', waist: 'any' },
    grows: true,
} as const satisfies AffixFamily;

export const healthy = defineAffix({
    ...vigor,
    name: 'Healthy',
    tiers: [{ level: 1, min: 8, max: 12 }],
    stats: (value) => ({ health: value }),
});

/** Values are in tenths of health per second. */
export const rested = defineAffix({
    ...vigor,
    name: 'Rested',
    tiers: [{ level: 1, min: 5, max: 10 }],
    stats: (value) => ({ naturalHealthRecovery: value / 10 }),
});
