import { toRadians, definePlayerSkill, CAST_PACE } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { CARD_THEMES } from '../tarotCards.ts';

/** A curse on everything in a circle, that helps the whole group. */
export const wither = definePlayerSkill({
    name: 'Wither',
    description: ({ damage }) =>
        `Throw a cursed card that deals ${damage} damage where it lands. Enemies hit are Withered.`,
    icon: 'M12 22 C12 16 11 13 7 11 C3 9 3 5 4 3 C9 3 12 6 12.5 10 C13 7 16 5 20 6 C20 10 17 12.5 14 12.5 C13.5 15 13.6 18 14 22 Z',
    theme: CARD_THEMES.death,
    vfx: { cast: 'throw', pose: 'deal', flight: 'card', explosion: 'curse' },
    category: 'utility',

    scales: { damage: 'spell' },
    windup: 0.12,
    recovery: 0.3,
    cooldown: 5,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 0.4, radius: 2.8, maxThrow: 11, flight: 0.4 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, radius, maxThrow, flight } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, flight, { from: { ...ctx.user.position } });
        for (const { landed, target } of await ctx.explode(spot, radius, damage))
            if (landed) ctx.give(target, 'withered');
    },
});
