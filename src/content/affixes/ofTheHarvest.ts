import { defineAffix } from '../../sim/api.ts';

/** Recovery: health from clearing packs, which does nothing against a boss. */
export const ofTheHarvest = defineAffix({
    name: 'of the Harvest',
    kind: 'suffix',
    family: 'harvest',
    rollsOn: ['weapon', 'waist', 'hands', 'back'],
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    describe: (value) => `Each kill heals you for ${value}.`,
    react: {
        kill(ctx) {
            ctx.heal(ctx.wearer, ctx.value);
        },
    },
});
