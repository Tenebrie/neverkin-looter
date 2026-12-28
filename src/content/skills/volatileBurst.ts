import { toRadians, defineWarnedAttack } from '../defineSkill.ts';
import { getLostPower } from '../riftPower.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/** What is left of someone volatile goes off a moment later. */
export const volatileBurst = defineWarnedAttack({
    theme: { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 },
    vfx: { explosion: 'fire' },

    damageType: 'fire',
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 1, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: getWarnedDamage(1.3), radius: 2.8, delay: 1.3 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, radius, delay } = ctx.values;
        const spot = { ...ctx.user.position };
        await ctx.telegraph(spot, radius, delay);
        ctx.explode(spot, radius, damage * getLostPower(ctx, { isWarned: true }));
    },
});
