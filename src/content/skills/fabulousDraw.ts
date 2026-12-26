import { toRadians, definePlayerSkill, CAST_PACE } from '../defineSkill.ts';
import {
    applyCard,
    CARD_VARIANTS,
    drawNextCard,
    getNextCard,
    HAND_SIZE,
    NEXT_CARD_COLORS,
} from '../tarotCards.ts';

/** Draws a card so fabulously that it hurts, and all the more because of what is on it. */
export const fabulousDraw = definePlayerSkill({
    name: 'Fabulous Draw',
    description: ({ damage, tower }) =>
        `Swing your next card for ${damage} damage. Hit someone to draw it.\nThe Tower explodes for ${tower} damage. [[Death]] leaves enemies Withered. The Moon leaves them Slowed.\nWith ${HAND_SIZE} cards in your hand there is no next one, so spend them.`,
    icon: 'M3 16 L8 4 L13 6 L8 18 Z M10 18 L14.5 6.5 L19 9 L13 20 Z M15.5 20 L20 10.5 L22.5 13 L18 21 Z',
    theme: { hot: 0xf6e8ff, main: 0xa868ff, deep: 0x3c1490 },
    vfx: {
        cast: 'flourish',
        pose: { melee: 'slash', ranged: 'wideShot', otherwise: 'flourish' },
        withBuff: NEXT_CARD_COLORS,
        variants: CARD_VARIANTS,
    },
    category: 'basic',

    scales: { damage: 'spell', tower: 'spell' },
    adds: { damage: { attack: 0.4 } },
    windup: 0.38,
    recovery: 0.4,
    moveFactor: CAST_PACE,
    area: { range: 2.9, arc: toRadians(190) },
    values: { damage: 0.275, tower: 0.1, radius: 2 },
    async execute(ctx) {
        const { damage, tower, radius } = ctx.values;
        const card = getNextCard(ctx);
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                return landed ? [target] : [];
            }),
        );
        const struck = hits.flat();
        if (!card || struck.length === 0) return;
        drawNextCard(ctx, card);
        if (card === 'tower') {
            const sum = { x: 0, y: 0 };
            for (const { position } of struck) {
                sum.x += position.x / struck.length;
                sum.y += position.y / struck.length;
            }
            ctx.explode(sum, radius, tower, { variant: card });
        }
        for (const target of struck) {
            applyCard(ctx, card, target);
            if (card !== 'tower') ctx.show(target.position, 0.8, { variant: card });
        }
    },
});
