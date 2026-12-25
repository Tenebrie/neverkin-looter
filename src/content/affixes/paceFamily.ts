import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Pace: skills that are over sooner, or that are back sooner.

const pace = {
    kind: 'prefix',
    family: 'pace',
    rollsOn: { hands: 'any', head: 'any', waist: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
} as const satisfies AffixFamily;

export const hasty = defineAffix({
    ...pace,
    name: 'Hasty',
    stats: (value) => ({ haste: value }),
});

export const rhythmic = defineAffix({
    ...pace,
    name: 'Rhythmic',
    stats: (value) => ({ tempo: value }),
});
