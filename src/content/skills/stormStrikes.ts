import { toRadians, defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/**
 * Lightning strikes in a few places around whoever the storm follows, evenly on all sides and never so close to it that two
 * strikes could hit the same one.
 */
export const stormStrikes = defineWarnedAttack({
    theme: { hot: 0xf0f8ff, main: 0x5ab4ff, deep: 0x1030a0 },
    vfx: { explosion: 'lightning' },

    damageType: 'static',
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 14, arc: toRadians(360) },
    hitsAllAround: true,
    values: {
        damage: getWarnedDamage(0.9, { times: 2 }),
        strikes: 3,
        radius: 1.5,
        delay: 0.9,
        near: 2.5,
        far: 5.5,
    },
    async execute(ctx) {
        const { damage, strikes, radius, delay, near, far } = ctx.values;
        if (ctx.targets().length === 0) return;
        const { x, y } = ctx.user.position;
        const turn = ctx.random() * Math.PI * 2;
        const strike = async (index: number) => {
            const angle = turn + (index / strikes) * Math.PI * 2;
            const out = near + ctx.random() * (far - near);
            const spot = { x: x + Math.cos(angle) * out, y: y + Math.sin(angle) * out };
            await ctx.telegraph(spot, radius, delay + index * 0.15);
            ctx.explode(spot, radius, damage);
        };
        await Promise.all(Array.from({ length: strikes }, (_, index) => strike(index)));
    },
});
