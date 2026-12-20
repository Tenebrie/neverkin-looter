import { toRadians, definePlayerSkill } from '../defineSkill.ts';
import { drawCard, HAND_SIZE } from '../tarotCards.ts';

/** Draws a card so fabulously that it hurts. */
export const fabulousDraw = definePlayerSkill({
    name: 'Fabulous Draw',
    description: ({ damage }) =>
        `Draw a card with a sweeping gesture that deals ${damage} damage all around in front of you. You can hold ${HAND_SIZE} cards.`,
    icon: 'M3 16 L8 4 L13 6 L8 18 Z M10 18 L14.5 6.5 L19 9 L13 20 Z M15.5 20 L20 10.5 L22.5 13 L18 21 Z',
    look: {
        palette: { hot: 0xf6e8ff, main: 0xa868ff, deep: 0x3c1490 },
        cast: 'flourish',
    },

    windup: 0.16,
    recovery: 0.42,
    moveFactor: 0.7,
    area: { range: 2.9, arc: toRadians(190) },
    values: { damage: 14 },
    changeSelf: drawCard,
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
    },
});
