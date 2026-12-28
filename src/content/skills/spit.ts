import { toRadians, defineBasicAttack } from '../defineSkill.ts';

/** How much of the way that its target goes meanwhile it aims ahead. */
const LEAD = 0.6;

/** Lobs something nasty at about where its target is going. A sudden turn gets away from it. */
export const spit = defineBasicAttack({
    theme: { hot: 0xf4ffb0, main: 0x9be22a, deep: 0x2c5a08 },
    vfx: { flight: 'orb', explosion: 'burst', pose: 'spit' },

    windup: 0.2,
    recovery: 0.5,
    cooldown: 2.2,
    moveFactor: 0.3,
    area: { range: 10, arc: toRadians(60) },
    aims: 'spot',
    values: { damage: 5, radius: 1.5, flight: 0.5 },
    async execute(ctx) {
        const { damage, radius, flight } = ctx.values;
        const [target] = ctx.targets();
        const ahead = target ? target.velocity : { x: 0, y: 0 };
        const spot = {
            x: ctx.aim.x + ahead.x * flight * LEAD,
            y: ctx.aim.y + ahead.y * flight * LEAD,
        };
        await ctx.telegraph(spot, radius, flight, { from: { ...ctx.user.position } });
        ctx.explode(spot, radius, damage);
    },
});
