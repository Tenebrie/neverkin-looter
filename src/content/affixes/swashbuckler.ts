import type { AffixPower, WornState } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Swashbuckler: Affix Power for whoever keeps the other hand empty. A second weapon brings affixes of its
// own, so these make those of one item count for more. Values are in percent.

const swashbuckler = {
    kind: 'prefix',
    family: 'swashbuckler',
    rollsOn: { weapon: ['singleWielding'] },
    guaranteed: true,
    needs: ({ isSingleWielding }: WornState) => isSingleWielding,
} as const satisfies AffixFamily;

/** How the lines of all of them begin. */
const POWER = 'Swashbuckling: gain {power} [[Affix Power]]';

export const daring = defineAffix({
    ...swashbuckler,
    name: 'Daring',
    tiers: [
        { level: 1, min: 50, max: 80 },
        { level: 6, min: 81, max: 110 },
    ],
    power: [
        {
            text: `${POWER} for this item`,
            to: 'thisItem',
            share: (value) => value / 100,
        },
    ],
});

/** Half of what it rolled for the weapon, and all of it for what is worn somewhere else. */
const showOff = (name: string, called: string, to: AffixPower['to'], details?: string) =>
    defineAffix({
        ...swashbuckler,
        name,
        tiers: [
            { level: 1, min: 80, max: 110 },
            { level: 6, min: 111, max: 140 },
        ],
        power: [
            {
                text: `${POWER} for this item`,
                to: 'thisItem',
                share: (value) => Math.round(value / 2) / 100,
            },
            {
                text: `${POWER} for your ${called}`,
                to,
                share: (value) => value / 100,
            },
        ],
        ...(details !== undefined && { details }),
    });

// Each is named after how one shows off that part of oneself.
export const puffing = showOff('Puffing', 'Chest Armor', ['torso']);
export const strutting = showOff('Strutting', 'Boots', ['feet', 'hooves'], 'Hooves count as boots');
export const preening = showOff('Preening', 'Helmet', ['head']);
