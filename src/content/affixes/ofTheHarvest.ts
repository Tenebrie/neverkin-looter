import { defineAffix } from '../defineAffix.ts';

/**
 * Recovery: health from clearing packs, which does nothing against a boss. Helping counts, so that
 * nobody has to race their friends for the last hit.
 */
export const ofTheHarvest = defineAffix({
    name: 'of the Harvest',
    kind: 'suffix',
    family: 'harvest',
    rollsOn: { weapon: 'any', waist: 'any', hands: 'any', back: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    describe: (value) => `Restore ${value} health after landing a [[killing blow]]`,
    react: {
        killingBlow(ctx) {
            ctx.heal(ctx.wearer, ctx.value);
        },
    },
});
