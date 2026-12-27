import { shadeTheme } from '../shadeTheme.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../defineSkill.ts';
import { flyToFirst } from '../straightFlight.ts';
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

/** Seconds that a card flies to the end of its range, as the `thrownCard` effect draws it. */
const FLIGHT = 0.35;
/** Between two looks at whether she stands on a card that lies there. */
const LOOK = 0.1;

/** One card after another, as quickly as she can. Some of them can be used again. */
export const fiftyTwoPickup = definePlayerSkill({
    name: '52 Pickup',
    description: ({ tower, other }) =>
        `Hold to throw your cards one by one, each at the first enemy in its way. The Tower deals ${tower} damage. [[Death]] and The Moon deal ${other}, and leave enemies Withered or Slowed.\nA card that kills falls to the ground. Walk over it to take it back.`,
    icon: 'M2 3 L8 1.5 L10.5 10.5 L4.5 12 Z M13 5 L20.5 3 L21.5 7 L14 9 Z M12 12 L17 10.5 L19.5 19 L14.5 20.5 Z M2.5 16 L9 14.5 L10.5 20.5 L4 22 Z',
    theme: shadeTheme(CARD_THEME, { hue: 13, light: -0.03 }),
    vfx: {
        ...{ cast: 'thrownCard', castLands: true, pose: 'deal' },
        withBuff: TOP_CARD_COLORS,
        variants: CARD_VARIANTS,
    },
    category: 'secondary',

    scales: { tower: 'spell', other: 'spell' },
    adds: { tower: { attack: 0.5 }, other: { attack: 0.35 } },
    windup: 0.1,
    recovery: 0.2,
    moveFactor: CAST_PACE,
    area: { range: 10, arc: toRadians(6) },
    values: { tower: 0.35, other: 0.225, width: 0.35, reach: 1 },
    outlivesUser: true,
    canUse: (self) => countCards(self) > 0,
    changeSelf(self) {
        const card = getTopCard(self);
        if (card) spendCard(self, card);
    },
    async execute(ctx) {
        const card = getTopCard({ stacksOf: (buff) => ctx.stacks[buff] ?? 0 });
        if (!card) return;
        const { tower, other, width, reach } = ctx.values;
        const damage = card === 'tower' ? tower : other;
        const { target } = await flyToFirst(ctx, { damage, width, seconds: FLIGHT });
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        if (!landed) return;
        applyCard(ctx, card, target);
        ctx.show(target.position, 0.7, { variant: card });
        if (target.health > 0) return;

        const spot = { ...target.position };
        ctx.tie(FLOOR[card], ctx.user, spot);
        const id = ctx.ties().at(-1)?.id;
        while (ctx.ties().some((tie) => tie.id === id)) {
            const isOnIt = ctx.friends(spot, reach).some((one) => one.id === ctx.user.id);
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
