import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Opportunist: stronger against an enemy that already has a status, decided as each hit lands, so
// that a hit which leaves the first status doesn't count it yet. Precision and ferocity count in
// that hit's critical roll.

const opportunist = {
    kind: 'prefix',
    family: 'opportunist',
    rollsOn: { weapon: 'any', hands: 'any', head: 'any' },
} as const satisfies AffixFamily;

export const keenEyed = defineAffix({
    ...opportunist,
    name: 'Keen-eyed',
    tiers: [{ level: 1, min: 8, max: 8 }],
    grows: true,
    against: {
        text: 'Gain {stat} against enemies with a status',
        holds: ({ statuses }) => statuses >= 1,
        stats: (value) => ({ precision: value }),
    },
});

export const cruel = defineAffix({
    ...opportunist,
    name: 'Cruel',
    tiers: [{ level: 1, min: 25, max: 25 }],
    grows: true,
    against: {
        text: 'Gain {stat} against enemies with a status',
        holds: ({ statuses }) => statuses >= 1,
        stats: (value) => ({ ferocity: value }),
    },
});

export const exploiting = defineAffix({
    ...opportunist,
    name: 'Exploiting',
    shelved: true,
    tiers: [{ level: 1, min: 10, max: 10 }],
    against: {
        text: 'Deal {stat} to enemies with two statuses or more.',
        holds: ({ statuses }) => statuses >= 2,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
