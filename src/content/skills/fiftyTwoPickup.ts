import type { SkillContext } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { shadeTheme } from '../shadeTheme.ts';
import {
    CARD_THEME,
    applyCard,
    CARD_VARIANTS,
    countCards,
    FLOOR,
    getTopCard,
    hasRoom,
    spendCard,
    takeCard,
    TOP_CARD_COLORS,
} from '../tarotCards.ts';

/** Between two looks at whether she stands on a card that lies there. */
const LOOK = 0.1;

/** The card that an attack spends, by the hand that she had before it. */
const getSpentCard = ({ stacks }: Pick<SkillContext, 'stacks'>) =>
    getTopCard({ stacksOf: (buff) => stacks[buff] ?? 0 });

/** One card after another, as quickly as her weapon lets her. Some of them can be used again. */
export const fiftyTwoPickup = defineWeaponSkill('fiftyTwoPickup', 'tarotDeck', {
    name: '52 Pickup',
    description: ({ tower }) =>
        `Hold to repeat. Each spends a card, every Tower first, then [[Death]], then The Moon.\nThe Tower explodes at the first enemy hit for ${tower} damage. Death leaves everyone hit Withered, and The Moon Slowed.\nIf the attack kills, the card falls to the ground. Walk over it to take it back.`,
    // Four cards, thrown about.
    icon: 'M2 3 L8 1.5 L10.5 10.5 L4.5 12 Z M13 5 L20.5 3 L21.5 7 L14 9 Z M12 12 L17 10.5 L19.5 19 L14.5 20.5 Z M2.5 16 L9 14.5 L10.5 20.5 L4 22 Z',
    styles: {
        // Three of them, and the way of the blade that sent them flying.
        swing: {
            icon: 'M2 3 L7.5 1.5 L10 10 L4.5 11.5 Z M10.5 3.5 L15.5 2 L16.5 6 L11.5 7.5 Z M2.5 15 L8 13.5 L9.5 18.5 L4 20 Z M19 2 Q27 14 9 22.5 Q20.5 13 19 2 Z',
        },
        // Three of them, and a point that goes between them.
        thrust: {
            icon: 'M2 3 L8 1.5 L10.5 10 L4.5 11.5 Z M15.5 11.5 L20.5 10 L22.5 18 L17.5 19.5 Z M9.5 18 L14 16.8 L15.2 21.3 L10.7 22.5 Z M22.5 1.5 L20.5 6.5 L4.5 22 L2.5 20 L18 4 Z',
        },
    },
    theme: shadeTheme(CARD_THEME, { hue: 13, light: -0.03 }),
    vfx: { withBuff: TOP_CARD_COLORS, variants: CARD_VARIANTS },
    category: 'secondary',

    scales: { damage: 'weapon', tower: 'weapon' },
    pace: { windup: 0.1, recovery: 0.2 },
    combo: 'light',
    values: { damage: 0.78, tower: 0.25, radius: 0.6, reach: 1 },
    canUse: (self) => countCards(self) > 0,
    changeSelf(self) {
        const card = getTopCard(self);
        if (card) spendCard(self, card);
    },
    async onHit(ctx, { targets, at, isFirst, reach }) {
        const card = getSpentCard(ctx);
        if (!card) return;
        for (const target of targets) applyCard(ctx, card, target);
        if (!isFirst) return;
        const { tower, radius } = ctx.values;
        if (card !== 'tower') {
            ctx.show(at, radius, { variant: card });
            return;
        }
        const hits = await ctx.explode(at, radius, tower, { variant: card });
        const landed = hits.flatMap((hit) => (hit.landed ? [hit.target] : []));
        for (const target of reach(landed)) applyCard(ctx, card, target);
    },
    async onEnd(ctx, hit) {
        const card = getSpentCard(ctx);
        // Only one card was spent, so only one falls, however many it killed.
        const killed = hit.find(({ health }) => health <= 0);
        if (!card || !killed) return;
        const spot = { ...killed.position };
        ctx.tie(FLOOR[card], ctx.user, spot);
        const id = ctx.ties().at(-1)?.id;
        while (ctx.ties().some((tie) => tie.id === id)) {
            const isOnIt = ctx
                .friends(spot, ctx.values.reach)
                .some((one) => one.id === ctx.user.id);
            const lying = ctx.ties().find((tie) => tie.id === id);
            if (isOnIt && lying && hasRoom(ctx)) {
                ctx.untie(lying);
                takeCard(ctx, card);
                return;
            }
            await ctx.wait(LOOK);
        }
    },
});
