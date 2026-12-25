import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Vigor: simply more of what keeps one going, and more of it every second. On a beast's back, which only
// Briar has, that is her tree sap, and on other clothes it is health.

const clothes = { head: 'any', torso: 'any', hands: 'any', legs: 'any', waist: 'any' } as const;
const more = { kind: 'prefix', family: 'vigor' } as const satisfies AffixFamily;
const faster = { kind: 'suffix', family: 'recovery' } as const satisfies AffixFamily;

export const healthy = defineAffix({
    ...more,
    name: 'Healthy',
    rollsOn: clothes,
    tiers: [{ level: 1, min: 8, max: 12 }],
    grows: true,
    stats: (value) => ({ health: value }),
});

/** It doesn't grow, as the costs of skills don't either. */
export const resinous = defineAffix({
    ...more,
    name: 'Resinous',
    rollsOn: { back: 'any' },
    tiers: [{ level: 1, min: 10, max: 20 }],
    stats: (value) => ({ resourceLimit: value }),
});

/** Values are in tenths of health per second. */
export const ofEarlyNights = defineAffix({
    ...faster,
    name: 'of Early Nights',
    rollsOn: clothes,
    tiers: [{ level: 1, min: 5, max: 10 }],
    grows: true,
    stats: (value) => ({ naturalHealthRecovery: value / 10 }),
});

/** When sap rises. Values are in tenths of sap per second, next to the one that everyone gets. */
export const ofEarlySpring = defineAffix({
    ...faster,
    name: 'of Early Spring',
    rollsOn: { back: 'any' },
    tiers: [{ level: 1, min: 2, max: 5 }],
    stats: (value) => ({ resourceRecovery: value / 10 }),
});
