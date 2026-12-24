import type { DamageType } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Altered: makes its item something else, which opens it to other affixes. What takes both hands has
// stronger versions, which are affixes of their own with the same name.

const altered = { kind: 'prefix', family: 'altered' } as const satisfies AffixFamily;
const supports = { tags: ['supporting'] } as const;

const supporting = {
    ...altered,
    name: 'Supporting',
    alters: supports,
    grows: true,
    stats: (value) => ({ healingPower: value }),
} as const satisfies AffixFamily;

export const supportingOneHanded = defineAffix({
    ...supporting,
    rollsOn: { weapon: ['oneHanded'], hands: 'any', head: 'any', torso: 'any' },
    tiers: [
        { level: 1, min: 5, max: 10 },
        { level: 6, min: 8, max: 15 },
    ],
});

/** Twice as much, as two weapons could each have one. */
export const supportingTwoHanded = defineAffix({
    ...supporting,
    rollsOn: { weapon: ['twoHanded'] },
    tiers: [
        { level: 1, min: 10, max: 20 },
        { level: 6, min: 16, max: 30 },
    ],
});

/** Values are in percent. */
const worried = {
    ...altered,
    name: 'Worried',
    alters: supports,
    when: {
        text: '{stat} while [[in a group]]',
        holds: ({ isInGroup }) => isInGroup,
        stats: (value) => ({ movementSpeed: value / 100 }),
    },
} as const satisfies AffixFamily;

// A slot asks for one of several tags, never for two at once. So these name the kinds of weapon for
// spells that take one hand and two.
export const worriedOneHanded = defineAffix({
    ...worried,
    rollsOn: { hands: 'any', weapon: ['tarotDeck'] },
    tiers: [
        { level: 1, min: 2, max: 4 },
        { level: 6, min: 4, max: 6 },
    ],
});

export const worriedTwoHanded = defineAffix({
    ...worried,
    rollsOn: { weapon: ['staff'] },
    tiers: [
        { level: 1, min: 4, max: 8 },
        { level: 6, min: 8, max: 12 },
    ],
});

/** All of what the weapon deals on its own becomes one type, so nothing about it rolls or can be stronger. */
const turn = (name: string, weakType: DamageType) =>
    defineAffix({
        ...altered,
        name,
        rollsOn: { weapon: 'any' },
        alters: { weakType },
        tiers: [{ level: 1, min: 1, max: 1 }],
    });

export const kindled = turn('Kindled', 'fire');
export const rimebound = turn('Rimebound', 'cold');
export const electrified = turn('Electrified', 'static');
export const weighted = turn('Weighted', 'kinetic');
/** Deals nothing any more, and heals allies instead. */
export const healing = turn('Healing', 'life');
/** Not `honed`, as items from before 2026-12-22 have an affix of that id that did something else. */
export const honedPhysical = turn('Honed', 'physical');
