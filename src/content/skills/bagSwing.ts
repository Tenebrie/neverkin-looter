import { defineBasicAttack, toRadians } from '../defineSkill.ts';

/** One bag after the other, around at whoever is in front. With nothing in them any more, it slaps. */
export const bagSwing = defineBasicAttack({
    theme: { hot: 0xffe4d0, main: 0xff4a2c, deep: 0x7a1408 },
    vfx: { pose: 'bagSwing', cast: 'slash', strike: { material: 'blunt' } },

    windup: 0.2,
    recovery: 1,
    moveFactor: 0.45,
    area: { range: 1.9, arc: toRadians(100) },
    aims: 'strike',
    values: { damage: 6 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
