import { raiseValue } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Movement: guaranteed on feet and hooves, as their first prefix. Move speed alone, or half of it and a stat
// that counts while moving. Values are in percent for move speed alone, and else what the stat comes to.

const movement = {
    kind: 'prefix',
    family: 'movement',
    rollsOn: { feet: 'any', hooves: 'any' },
    guaranteed: true,
} as const satisfies AffixFamily;

export const quick = defineAffix({
    ...movement,
    name: 'Quick',
    tiers: [{ level: 1, min: 10, max: 10 }],
    stats: (value) => ({ movementSpeed: value / 100 }),
});

/** Half of what move speed alone gives, in percent. */
const HALF = 5;

const mixed = {
    ...movement,
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    // The same in every tier, as percentages don't grow.
    stats: (_value, _state, power) => ({ movementSpeed: raiseValue(HALF, power) / 100 }),
} as const satisfies AffixFamily;
const whileMoving = {
    text: '{stat} while moving',
    holds: ({ isMoving }: { isMoving: boolean }) => isMoving,
};

export const purposeful = defineAffix({
    ...mixed,
    name: 'Purposeful',
    when: { ...whileMoving, stats: (value) => ({ haste: value }) },
});

export const restless = defineAffix({
    ...mixed,
    name: 'Restless',
    when: { ...whileMoving, stats: (value) => ({ tempo: value }) },
});
