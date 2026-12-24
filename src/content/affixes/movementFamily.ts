import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Movement: guaranteed on feet and hooves, as their first prefix, so the choice is what to give up
// for it. Values are in percent. Sure waits for poise, which would make pushes hold for less.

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

/** How long it takes to get going, and how long that lasts after stopping, in seconds. */
const GOING = 1;
const AFTER = 2;

export const purposeful = defineAffix({
    ...movement,
    name: 'Purposeful',
    tiers: [{ level: 1, min: 20, max: 20 }],
    stats: (value) => ({ movementSpeed: value / 100 }),
    when: {
        text: `Deal {stat} for ${AFTER} s after moving for at least *${GOING} second*.`,
        holds: ({ stillFor, movedFor }) => movedFor >= GOING && stillFor < AFTER,
        stats: () => ({ moreDamage: 0.06 }),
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
