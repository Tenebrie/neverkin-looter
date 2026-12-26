import { defineBasicAttack, toRadians } from '../defineSkill.ts';

/**
 * A STAND-IN for the Vendling's attack, which isn't designed yet: a plain lob at where someone stands, only so that
 * it does something meanwhile. To replace it, write the real one and put it first in `actors/vendling.ts`. Nothing
 * else knows of this one.
 */
export const standInShot = defineBasicAttack({
    theme: { hot: 0xffe4d0, main: 0xff5a3c, deep: 0x7a1408 },
    vfx: { flight: 'orb', explosion: 'burst', pose: 'spit' },

    windup: 0.2,
    recovery: 0.6,
    cooldown: 2.4,
    moveFactor: 0.3,
    area: { range: 9.5, arc: toRadians(60) },
    values: { damage: 5, radius: 1.4, flight: 0.6 },
    async execute(ctx) {
        const { damage, radius, flight } = ctx.values;
        const spot = { ...ctx.aim };
        await ctx.telegraph(spot, radius, flight, { from: { ...ctx.user.position } });
        ctx.explode(spot, radius, damage);
    },
});
