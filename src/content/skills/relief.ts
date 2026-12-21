import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

/** A rare monster's reward, until there is loot: health for everyone who was there. */
export const relief = defineMonsterSkill({
    theme: { hot: 0xfffbe0, main: 0xffc83a, deep: 0x8a5a08 },
    vfx: { explosion: 'bloom' },

    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 16, arc: toRadians(360) },
    hitsAllAround: true,
    values: { healing: 50 },
    outlivesUser: true,
    execute(ctx) {
        ctx.show(ctx.user.position, 2.4);
        for (const target of ctx.targets()) {
            ctx.show(target.position, 1.3);
            ctx.heal(target, ctx.values.healing);
        }
    },
});
