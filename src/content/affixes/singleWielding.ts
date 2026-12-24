import { defineAffix } from '../../sim/api.ts';
import type { WeaponTag } from '../weaponKinds.ts';

// Single-wielding: for a weapon that wants the other hand empty. Two weapons swing faster and bring twice
// the affixes, so these have to be worth a hand. Values are in percent.

const TAG: WeaponTag = 'singleWielding';
const singleWielding = {
    rollsOn: ['weapon'],
    onWeapons: { with: TAG },
    tiers: [{ level: 1, min: 12, max: 18 }],
} as const;
const text = 'Gain {stat} while your off-hand is empty.';

export const poised = defineAffix({
    ...singleWielding,
    name: 'Poised',
    kind: 'prefix',
    family: 'enGarde',
    when: {
        text,
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ precision: value / 100 }),
    },
});

export const flourishing = defineAffix({
    ...singleWielding,
    name: 'Flourishing',
    kind: 'prefix',
    family: 'enGarde',
    when: {
        text,
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ haste: value / 100 }),
    },
});

export const ofTheFreeHand = defineAffix({
    ...singleWielding,
    name: 'of the Free Hand',
    kind: 'suffix',
    family: 'freeHand',
    when: {
        text: 'Deal {stat} while your off-hand is empty.',
        holds: ({ isSingleWielding }) => isSingleWielding,
        stats: (value) => ({ moreDamage: value / 100 }),
    },
});
