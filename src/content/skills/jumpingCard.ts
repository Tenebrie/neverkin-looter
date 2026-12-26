import { defineMonsterSkill, toRadians } from '../defineSkill.ts';
import { applyCard, CARD_VARIANTS, getTopCard } from '../tarotCards.ts';

/** A card out of a House of Cards, at whoever hit her. Nobody has this on their bar. */
export const jumpingCard = defineMonsterSkill({
    theme: { hot: 0xf6e8ff, main: 0xa868ff, deep: 0x3c1490 },
    vfx: { flight: 'card', explosion: 'burst', variants: CARD_VARIANTS },

    scales: { damage: 'spell', tower: 'spell' },
    adds: { damage: { attack: 0.6 } },
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 1, arc: toRadians(360) },
    values: { damage: 0.5, tower: 0.625, radius: 1.6, flight: 0.2, search: 1.2 },
    outlivesUser: true,
    async execute(ctx) {
        const card = getTopCard({ stacksOf: (buff) => ctx.stacks[buff] ?? 0 });
        if (!card) return;
        const { damage, tower, radius, flight, search } = ctx.values;
        const options = { variant: card };
        await ctx.telegraph(ctx.aim, 0.6, flight, { ...options, from: { ...ctx.user.position } });
        const [target] = ctx.opponents(ctx.aim, search);
        if (!target) return;
        void ctx.damage(target, damage, { direct: true });
        applyCard(ctx, card, target);
        if (card === 'tower') void ctx.explode(target.position, radius, tower, options);
        else ctx.show(target.position, 0.8, options);
    },
});
