import { defineBasicAttack, toRadians } from '../defineSkill.ts';

/** The basket, into someone's hip. It has all of its weight behind it. */
export const shove = defineBasicAttack({
    theme: { hot: 0xffe4d0, main: 0xff4a2c, deep: 0x7a1408 },
    vfx: { pose: 'shove', cast: 'shove', strike: { material: 'blunt' } },

    windup: 0.22,
    recovery: 1.1,
    moveFactor: 0.4,
    area: { range: 1.8, arc: toRadians(70) },
    aims: 'strike',
    values: { damage: 8 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
