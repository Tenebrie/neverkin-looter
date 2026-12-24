import { getWoundsFor } from '../ailments.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { limitThrow } from '../limitThrow.ts';
import { costsSap } from '../treeSap.ts';

const COST = 15;
export const BRAMBLE_THEME = {
    hot: 0xe8ffb0,
    main: 0x9cc43c,
    deep: 0x4a2f18,
    warning: 0x6f8f34,
} as const;

/** Thorny roots out of the ground, all at once. */
export const naturalNuisance = definePlayerSkill({
    name: 'Natural Nuisance',
    description: ({ damage, bleed, radius }) =>
        `Thorny roots burst out of the ground where you aim, for ${damage} damage to everyone within ${radius} m, who then bleed for ${bleed} more.\nCosts ${COST} sap.`,
    icon:
        'M11 23 C11 17 7 16 6 11 C5.4 8 6.5 5 9 2 C8.6 6 9 8.6 11 11 C12 7 14 5 18 4 C15 7 14 10 14.6 13 C16 11 18.4 10 21.5 10.4 C17.6 12 15.6 15 15 23 Z ' +
        'M3 13 L6.4 13.8 L6.9 15.2 Z M20 16 L16.4 17.2 L16.2 18.8 Z M2.5 20 L10 20.6 L10 22.6 L2.5 22 Z',
    theme: BRAMBLE_THEME,
    vfx: { pose: 'castOnSelf', explosion: 'roots' },
    section: 'utility',

    scales: { damage: 'thorns' },
    adds: { damage: { spell: 1.6 }, bleed: { attack: 0.8 }, radius: { spell: 0.04 } },
    windup: 0.26,
    recovery: 0.32,
    moveFactor: 0.6,
    area: { range: 1, arc: toRadians(60) },
    values: { damage: 2.5, bleed: 0, radius: 1.8, maxThrow: 10, warning: 0.2 },
    ...costsSap(COST),
    outlivesUser: true,
    async execute(ctx) {
        const { damage, bleed, radius, maxThrow, warning } = ctx.values;
        const spot = limitThrow(ctx, maxThrow);
        await ctx.telegraph(spot, radius, warning);
        for (const { target, landed } of await ctx.explode(spot, radius, damage))
            if (landed) ctx.give(target, 'wounded', { stacks: getWoundsFor(bleed) });
    },
});
