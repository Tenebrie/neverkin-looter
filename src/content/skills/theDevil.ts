import { toRadians, definePlayerSkill } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';

/** Drags enemies together, ready for something else to land on them. */
export const theDevil = definePlayerSkill({
    name: 'The Devil',
    description: ({ damage, delay }) =>
        `Throw a trap that springs after ${delay} s. It deals ${damage} damage, and drags everyone nearby to its middle. Heavy enemies only come half the way.`,
    icon: 'M4 2 C4 7 6 9 8 9.5 A6 6 0 0 1 16 9.5 C18 9 20 7 20 2 C23 8 21 12 18 13 A6.2 6.2 0 0 1 6 13 C3 12 1 8 4 2 Z M11 19 L13 19 L13 23 L11 23 Z',
    theme: { hot: 0xffc8f4, main: 0xd83aff, deep: 0x4a0a70 },
    vfx: { cast: 'throw', pose: 'deal', flight: 'card', explosion: 'moonburst' },

    lane: 'spell',
    scales: { damage: 'spell' },
    windup: 0.12,
    recovery: 0.3,
    cooldown: 9,
    moveFactor: 0.7,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 0.6, radius: 4.2, maxThrow: 11, delay: 0.6, pull: 0.25 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, radius, maxThrow, delay, pull } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, delay, { from: { ...ctx.user.position } });
        for (const { landed, target } of await ctx.explode(spot, radius, damage))
            if (landed) ctx.drag(target, spot, pull);
    },
});
