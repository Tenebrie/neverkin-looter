import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

/** Smaller ones of the same kind take its place. They don't split any further. */
export const splitApart = defineMonsterSkill({
    theme: { hot: 0xffe0ff, main: 0xe25cff, deep: 0x5a0a78 },
    vfx: { explosion: 'curse' },

    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 1, arc: toRadians(360) },
    values: { parts: 3, apart: 0.8 },
    outlivesUser: true,
    execute(ctx) {
        const { parts, apart } = ctx.values;
        const { kind, position } = ctx.user;
        ctx.show(position, 1.5);
        for (let i = 0; i < parts; i++) {
            const angle = (i / parts) * Math.PI * 2;
            const spot = {
                x: position.x + Math.cos(angle) * apart,
                y: position.y + Math.sin(angle) * apart,
            };
            const { crowded = 0, riftborn = 0 } = ctx.stacks;
            ctx.summon(kind, spot, { buffs: { splinter: 1, crowded, riftborn } });
        }
    },
});
