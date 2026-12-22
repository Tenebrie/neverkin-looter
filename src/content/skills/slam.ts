import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

/** Hits everything around, after a long warning. */
export const slam = defineMonsterSkill({
    theme: { hot: 0xffd0dc, main: 0xff3468, deep: 0x7a0a2c },
    vfx: { pose: 'embrace', windup: 'area', cast: 'slam' },

    windup: 0.9,
    recovery: 0.8,
    cooldown: 2.4,
    moveFactor: 0,
    area: { range: 3.6, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: 22 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
