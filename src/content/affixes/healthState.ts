import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Health: for those who are hardly hurt, and for those who nearly fell. Two families, as one can be ready for
// both.

const rollsOn = {
    ...{ torso: 'any', waist: 'any', head: 'any', back: 'any', legs: 'any' },
    ...{ feet: 'any', hooves: 'any' },
} as const satisfies AffixFamily['rollsOn'];

const onLowHealth = {
    kind: 'suffix',
    family: 'nerve',
    rollsOn,
    grows: true,
} as const satisfies AffixFamily;
const LOW = '{stat} while on [[low health]]';

const onFullHealth = {
    kind: 'suffix',
    family: 'unhurt',
    rollsOn,
    grows: true,
} as const satisfies AffixFamily;
const FULL = '{stat} while on [[full health]]';

/** Faster when it matters. */
export const ofNerve = defineAffix({
    ...onLowHealth,
    name: 'of Nerve',
    tiers: [{ level: 1, min: 10, max: 10 }],
    when: {
        text: LOW,
        holds: ({ isOnLowHealth }) => isOnLowHealth,
        stats: (value) => ({ haste: value }),
    },
});

export const ofTheLastStand = defineAffix({
    ...onLowHealth,
    name: 'of the Last Stand',
    tiers: [{ level: 1, min: 10, max: 15 }],
    when: {
        text: LOW,
        holds: ({ isOnLowHealth }) => isOnLowHealth,
        stats: (value) => ({ armor: value }),
    },
});

export const ofTheCorneredRat = defineAffix({
    ...onLowHealth,
    name: 'of the Cornered Rat',
    tiers: [{ level: 1, min: 12, max: 18 }],
    when: {
        text: LOW,
        holds: ({ isOnLowHealth }) => isOnLowHealth,
        stats: (value) => ({ might: value }),
    },
});

export const ofTheEarlyBird = defineAffix({
    ...onFullHealth,
    name: 'of the Early Bird',
    tiers: [{ level: 1, min: 8, max: 12 }],
    when: {
        text: FULL,
        holds: ({ isOnFullHealth }) => isOnFullHealth,
        stats: (value) => ({ might: value }),
    },
});

export const ofMorningCoffee = defineAffix({
    ...onFullHealth,
    name: 'of Morning Coffee',
    tiers: [{ level: 1, min: 6, max: 9 }],
    when: {
        text: FULL,
        holds: ({ isOnFullHealth }) => isOnFullHealth,
        stats: (value) => ({ haste: value }),
    },
});

export const ofCleanSheets = defineAffix({
    ...onFullHealth,
    name: 'of Clean Sheets',
    tiers: [{ level: 1, min: 8, max: 12 }],
    when: {
        text: FULL,
        holds: ({ isOnFullHealth }) => isOnFullHealth,
        stats: (value) => ({ armor: value }),
    },
});
