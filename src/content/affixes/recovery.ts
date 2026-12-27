import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Recovery: what comes back by itself. It is what belts are for, as in games where potions hang from them.

const recovery = {
    kind: 'prefix',
    family: 'recovery',
    rollsOn: { waist: 'any' },
} as const satisfies AffixFamily;

/** Values are in tenths of health per second. */
export const rested = defineAffix({
    ...recovery,
    name: 'Rested',
    tiers: [{ level: 1, min: 5, max: 10 }],
    grows: true,
    stats: (value) => ({ naturalHealthRecovery: value / 10 }),
});

/** Values are in percent. */
export const airing = defineAffix({
    ...recovery,
    name: 'Airing',
    tiers: [
        { level: 1, min: 20, max: 30 },
        { level: 6, min: 31, max: 45 },
    ],
    stats: (value) => ({ naturalResistanceRecovery: value / 100 }),
});
