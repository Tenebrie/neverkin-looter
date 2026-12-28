import { defineBasicAttack, toRadians } from '../defineSkill.ts';

/** A shopping bag in the ribs, from someone who came with a dozen others. Each one hardly hurts. */
export const bagBump = defineBasicAttack({
    theme: { hot: 0xffe4ec, main: 0xff3f6e, deep: 0x7a1030 },
    vfx: { pose: 'bagSwing', cast: 'slash', strike: { material: 'blunt' } },

    windup: 0.15,
    recovery: 0.8,
    moveFactor: 0.4,
    area: { range: 1.25, arc: toRadians(70) },
    aims: 'strike',
    values: { damage: 2 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
