import { defineMonsterSkill, toRadians } from '../defineSkill.ts';
import { applyCard, CARD_BLAST, CARD_VARIANTS, CARDS, countStuck } from '../tarotCards.ts';

/** A share of spell power. */
export const VERDICT = { blast: 3.15 };
export const VERDICT_THEME = { hot: 0xffffff, main: 0xffe27a, deep: 0x9a6a10 };

/** What goes off where someone is judged. Their buffs are its stacks, see `BuffDef.burstsInto`. */
export const verdict = defineMonsterSkill({
    theme: VERDICT_THEME,
    vfx: { explosion: 'burst', variants: CARD_VARIANTS },

    scales: { blast: 'spell', tower: 'spell', death: 'spell', moon: 'spell' },
    windup: 0,
    recovery: 0,
    cooldown: 0,
    moveFactor: 1,
    area: { range: 1, arc: toRadians(360) },
    values: { ...VERDICT, reach: 2.9, ...CARD_BLAST, stagger: 0.12 },
    outlivesUser: true,
    async execute(ctx) {
        const { blast, reach, radius, stagger } = ctx.values;
        void ctx.explode(ctx.aim, reach, blast);
        for (const card of CARDS) {
            const count = countStuck(ctx, card);
            if (count === 0) continue;
            await ctx.wait(stagger);
            // All of a kind at once, as many would only hide each other.
            const amount = ctx.values[card] * count;
            const hits = await ctx.explode(ctx.aim, radius, amount, { variant: card });
            for (const { landed, target } of hits) if (landed) applyCard(ctx, card, target);
        }
    },
});
