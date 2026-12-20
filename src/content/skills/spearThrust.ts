import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_PALETTE } from '../treeSap.ts';

/** Long and narrow, with all her weight behind it. */
export const spearThrust = definePlayerSkill({
    name: 'Spear Thrust',
    description: ({ damage }) =>
        `Thrust your spear far ahead for ${damage} damage, and nudge whoever it hits back.`,
    icon: 'M2 20.5 L14 8.5 L12.5 7 L22 2 L17 11.5 L15.5 10 L3.5 22 Z',
    look: { palette: LEAF_PALETTE, cast: 'thrust', pose: 'thrust' },

    windup: 0.18,
    recovery: 0.36,
    moveFactor: 0.6,
    area: { range: 4.4, arc: toRadians(26) },
    values: { damage: 18, push: 0.8, seconds: 0.12 },
    async execute(ctx) {
        const { damage, push, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, push);
        await Promise.all(
            ctx.targets().map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                // A nudge isn't enough to stop an attack. That is what her hooves are for.
                if (landed) ctx.push(target, by, seconds, { interrupts: false });
            }),
        );
    },
});
