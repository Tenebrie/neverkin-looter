import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Critical: precision and ferocity multiply each other, so having both takes two items.

const critical = {
    kind: 'prefix',
    family: 'critical',
    rollsOn: { weapon: 'any', hands: 'any' },
    grows: true,
} as const satisfies AffixFamily;

export const precise = defineAffix({
    ...critical,
    name: 'Precise',
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ precision: value }),
});

/** Three times as much, as it only counts for critical hits. */
export const ferocious = defineAffix({
    ...critical,
    name: 'Ferocious',
    tiers: [{ level: 1, min: 9, max: 15 }],
    stats: (value) => ({ ferocity: value }),
});
