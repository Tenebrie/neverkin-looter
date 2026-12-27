import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Resource: more of what a class spends. Each class has its own, which only roll for it. None of them grow, as
// the costs of skills don't either.

const resource = {
    kind: 'prefix',
    family: 'resource',
    // On belts, as all that one recovers with is. Every body wears one.
    rollsOn: { waist: 'any' },
} as const satisfies AffixFamily;
const sap = {
    ...resource,
    onlyFor: 'sentinel',
    details: 'Only for Sentinels',
} as const satisfies AffixFamily;

export const resinous = defineAffix({
    ...sap,
    name: 'Resinous',
    tiers: [
        { level: 1, min: 10, max: 20 },
        { level: 6, min: 21, max: 30 },
    ],
    stats: (value) => ({ resourceLimit: value }),
});

/** Values are in tenths of sap per second, next to the one that everyone gets. */
export const sprouting = defineAffix({
    ...sap,
    name: 'Sprouting',
    tiers: [
        { level: 1, min: 2, max: 5 },
        { level: 6, min: 6, max: 8 },
    ],
    stats: (value) => ({ resourceRecovery: value / 10 }),
});
