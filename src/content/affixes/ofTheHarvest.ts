import { defineAffix } from '../defineAffix.ts';

/** Recovery: health from clearing packs, which does nothing against a boss. */
export const ofTheHarvest = defineAffix({
    name: 'of the Harvest',
    kind: 'suffix',
    family: 'harvest',
    rollsOn: { weapon: 'any', waist: 'any', hands: 'any', back: 'any' },
    tiers: [{ level: 1, min: 3, max: 5 }],
    grows: true,
    describe: (value) => `Restore ${value} life on kill.`,
    react: {
        kill(ctx) {
            ctx.heal(ctx.wearer, ctx.value);
        },
    },
});
