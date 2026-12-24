import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Single-wielding: for a weapon that wants the other hand empty. Two weapons swing faster and bring twice
// the affixes, so these have to be worth a hand.

const singleWielding = {
    rollsOn: { weapon: ['singleWielding'] },
    tiers: [{ level: 1, min: 12, max: 18 }],
} as const satisfies AffixFamily;
const text = 'Gain {stat} while your off-hand is empty';

export const poised = defineAffix({
    ...singleWielding,
    name: 'Poised',
    kind: 'prefix',
    family: 'enGarde',
    grows: true,
    when: {
        text,
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ precision: value }),
    },
});

export const flourishing = defineAffix({
    ...singleWielding,
    name: 'Flourishing',
    kind: 'prefix',
    family: 'enGarde',
    grows: true,
    when: {
        text,
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ haste: value }),
    },
});

/** Its value is in percent. */
export const ofTheFreeHand = defineAffix({
    ...singleWielding,
    name: 'of the Free Hand',
    kind: 'suffix',
    family: 'freeHand',
    shelved: true,
    when: {
        text: 'Deal {stat} while your off-hand is empty.',
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
