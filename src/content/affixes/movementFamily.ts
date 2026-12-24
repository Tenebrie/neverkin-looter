import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Movement: guaranteed on feet and hooves, as their first prefix, so the choice is what to give up
// for it. Values are in percent, except those of Purposeful. Sure waits for poise, which would make pushes hold for less.

const movement = {
    kind: 'prefix',
    family: 'movement',
    rollsOn: { feet: 'any', hooves: 'any' },
    guaranteed: true,
} as const satisfies AffixFamily;

export const quick = defineAffix({
    ...movement,
    name: 'Quick',
    tiers: [{ level: 1, min: 25, max: 25 }],
    stats: (value) => ({ movementSpeed: value / 100 }),
});

/** It rolls its haste, as its movement speed is the same for all. */
export const purposeful = defineAffix({
    ...movement,
    name: 'Purposeful',
    tiers: [{ level: 1, min: 10, max: 10 }],
    grows: true,
    stats: () => ({ movementSpeed: 0.2 }),
    when: {
        text: '{stat} while moving',
        holds: ({ stillFor, movedFor }) => movedFor > 0 && stillFor === 0,
        stats: (value) => ({ haste: value }),
    },
});

export const light = defineAffix({
    ...movement,
    name: 'Light',
    tiers: [{ level: 1, min: 20, max: 20 }],
    stats: (value) => ({ movementSpeed: value / 100, dodgeRecovery: 0.15 }),
});

export const quiet = defineAffix({
    ...movement,
    name: 'Quiet',
    tiers: [{ level: 1, min: 20, max: 20 }],
    stats: (value) => ({ movementSpeed: value / 100, stealth: 0.25 }),
});
