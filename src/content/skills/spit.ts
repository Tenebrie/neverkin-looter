import { toRadians, defineMonsterSkill } from '../defineSkill.ts';

/** Lobs something nasty at where its target stood. Slow enough to walk away from. */
export const spit = defineMonsterSkill({
    look: {
        palette: { hot: 0xf4ffb0, main: 0x9be22a, deep: 0x2c5a08 },
        flight: 'orb',
        explosion: 'burst',
        pose: 'spit',
    },

    windup: 0.5,
    recovery: 0.5,
    cooldown: 2.2,
    moveFactor: 0.3,
    area: { range: 10, arc: toRadians(60) },
    values: { damage: 10, radius: 1.5, flight: 0.9 },
    async execute(ctx) {
        const { damage, radius, flight } = ctx.values;
        const spot = { ...ctx.aim };
        await ctx.telegraph(spot, radius, flight, { from: { ...ctx.user.position } });
        ctx.explode(spot, radius, damage);
    },
});
