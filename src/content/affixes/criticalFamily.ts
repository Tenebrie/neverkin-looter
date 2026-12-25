import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Critical: precision and ferocity multiply each other, so having both takes two items.

const critical = {
    kind: 'prefix',
    family: 'critical',
    rollsOn: { weapon: 'any', hands: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
} as const satisfies AffixFamily;

export const precise = defineAffix({
    ...critical,
    name: 'Precise',
    stats: (value) => ({ precision: value }),
});

export const ferocious = defineAffix({
    ...critical,
    name: 'Ferocious',
    stats: (value) => ({ ferocity: value }),
});
