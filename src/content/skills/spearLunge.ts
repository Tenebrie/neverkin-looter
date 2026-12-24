import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_THEME, tapSap } from '../treeSap.ts';

/** A share of what the weapon goes by. */
export const LUNGE_DAMAGE = 2.5;
export const SPEAR_ICON = 'M2 20.5 L14 8.5 L12.5 7 L22 2 L17 11.5 L15.5 10 L3.5 22 Z';

/** What Thrust becomes after two jabs. She draws back first, so that it feels heavier. */
export const spearLunge = definePlayerSkill({
    name: 'Lunge',
    description: ({ damage }) => `Drive your weapon forwards for ${damage} damage.`,
    icon: SPEAR_ICON,
    theme: LEAF_THEME,
    vfx: { cast: 'lunge', castFollows: true, pose: 'lunge' },

    needs: 'melee',
    scales: { damage: 'weapon' },
    windup: 0.14,
    recovery: 0.36,
    // Together with the slower jabs, about as fast as walking.
    moveFactor: 1.2,
    area: { range: 5.2, arc: toRadians(30) },
    values: { damage: LUNGE_DAMAGE, push: 2.4, seconds: 0.16 },
    changeSelf: (self) => self.take('rhythm'),
    async execute(ctx) {
        const { damage, push, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, push);
        await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                if (!landed) return;
                tapSap(ctx, target);
                // Stopping attacks is what her hooves are for.
                ctx.push(target, by, seconds, { interrupts: false });
            }),
        );
    },
});
