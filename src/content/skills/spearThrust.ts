import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { LEAF_THEME, TAPPED, tapSap } from '../treeSap.ts';
import { LUNGE_DAMAGE, SPEAR_ICON } from './spearLunge.ts';

const JABS = 2;

/** How many jabs she has made in a row. Hidden, as her weapon already shows it. */
export const rhythm: BuffDef = { seconds: 1, maxStacks: JABS };

/** Quick and narrow. Every third one is a lunge. */
export const spearThrust = definePlayerSkill({
    name: 'Thrust',
    description: ({ damage, lunge }) =>
        `Jab for ${damage} damage. After ${JABS} jabs in a row, lunge for ${lunge} and shove enemies back.\nEach hit on a Pinned or Immobilized enemy gives ${TAPPED} sap.`,
    icon: SPEAR_ICON,
    theme: LEAF_THEME,
    vfx: { cast: 'thrust', castFollows: true, pose: 'jab' },

    needs: 'melee',
    variations: ['thornShot'],
    scales: { damage: 'weapon', lunge: 'weapon' },
    windup: 0.05,
    recovery: 0.24,
    moveFactor: 0.8,
    area: { range: 4.4, arc: toRadians(26) },
    values: { damage: 1.1, lunge: LUNGE_DAMAGE, push: 0.3, seconds: 0.08 },
    followUp: { skill: 'spearLunge', buff: 'rhythm', stacks: JABS },
    changeSelf: (self) => self.give('rhythm'),
    async execute(ctx) {
        const { damage, push, seconds } = ctx.values;
        const by = toVector(ctx.user.facing, push);
        await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                if (!landed) return;
                tapSap(ctx, target);
                ctx.push(target, by, seconds, { interrupts: false });
            }),
        );
    },
});
