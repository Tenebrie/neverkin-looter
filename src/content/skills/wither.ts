import type { BuffDef } from '../../sim/api.ts';
import { toRadians, definePlayerSkill } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { CARD_THEMES } from '../tarotCards.ts';

const WEAR = 5;
const SECONDS = 5;
const HEALING = 2;

/** Also given by the Death card. */
export const withered: BuffDef = {
    name: 'Withered',
    description: 'Losing health. Heals whoever hits it.',
    theme: CARD_THEMES.death,
    vfx: { mark: 'wisps' },
    seconds: SECONDS,
    wear: WEAR,
    onHit: (ctx, { source }) => ctx.heal(source, HEALING),
};

/** A curse on everything in a circle, that helps the whole group. */
export const wither = definePlayerSkill({
    name: 'Wither',
    description: ({ damage }) =>
        `Throw a cursed card that deals ${damage} damage where it lands. Whoever it hits withers, and loses ${WEAR * SECONDS} health over ${SECONDS} s. Anyone who hits the withered heals for ${HEALING}.`,
    icon: 'M12 22 C12 16 11 13 7 11 C3 9 3 5 4 3 C9 3 12 6 12.5 10 C13 7 16 5 20 6 C20 10 17 12.5 14 12.5 C13.5 15 13.6 18 14 22 Z',
    theme: CARD_THEMES.death,
    vfx: { cast: 'throw', flight: 'card', explosion: 'curse' },

    lane: 'spell',
    scales: { damage: 'spell' },
    windup: 0.12,
    recovery: 0.3,
    cooldown: 5,
    moveFactor: 0.7,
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
