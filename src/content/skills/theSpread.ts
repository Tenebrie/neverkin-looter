import type { SkillContext } from '../../sim/api.ts';
import { toRadians, definePlayerSkill } from '../defineSkill.ts';
import type { Card } from '../tarotCards.ts';
import { CARD_PALETTES, CARDS, countCards, getHand } from '../tarotCards.ts';

/** Where cards land for every size of hand: to the right, and onwards. The first is the middle. */
const LAYOUTS: readonly (readonly (readonly [number, number])[])[] = [
    [],
    [[0, 0]],
    [
        [-0.6, 0],
        [0.6, 0],
    ],
    // Past, present and future.
    [
        [0, 0],
        [-1.1, 0],
        [1.1, 0],
    ],
    [
        [0, -0.8],
        [0, 0.8],
        [-0.8, 0],
        [0.8, 0],
    ],
    // The cross.
    [
        [0, 0],
        [-1.1, 0],
        [1.1, 0],
        [0, -1.1],
        [0, 1.1],
    ],
];

const values = {
    tower: 20,
    death: 9,
    moon: 9,
    radius: 2.1,
    /** Between two cards. */
    spacing: 2.4,
    maxThrow: 11,
    /** Seconds until the first one goes off, and between one and the next. */
    delay: 0.9,
    stagger: 0.07,
};

async function play(
    ctx: SkillContext<typeof values>,
    card: Card,
    spot: { x: number; y: number },
    seconds: number,
) {
    const { radius, [card]: damage } = ctx.values;
    const options = { variant: card };
    await ctx.telegraph(spot, radius, seconds, { ...options, from: { ...ctx.user.position } });
    const hits = await ctx.explode(spot, radius, damage, options);
    for (const { landed, target } of hits) {
        if (!landed) continue;
        if (card === 'death') ctx.give(target, 'withered');
        if (card === 'moon') ctx.give(target, 'moonstruck');
    }
}

/** Throws the whole hand. What lands where depends on how many cards there are. */
export const theSpread = definePlayerSkill({
    name: 'The Spread',
    description: ({ tower, death, moon, delay }) =>
        `Throw all your cards. They land in a layout that depends on their number, and go off after ${delay} s. The Tower deals ${tower} damage. Death deals ${death} and withers. The Moon deals ${moon} and slows.`,
    icon: 'M10 2 L14 2 L14 8 L10 8 Z M10 16 L14 16 L14 22 L10 22 Z M2 9 L6 9 L6 15 L2 15 Z M18 9 L22 9 L22 15 L18 15 Z M10 9 L14 9 L14 15 L10 15 Z',
    look: {
        palette: { hot: 0xf6e8ff, main: 0xa868ff, deep: 0x3c1490 },
        cast: 'throw',
        flight: 'card',
        explosion: 'burst',
        variants: {
            tower: { palette: CARD_PALETTES.tower },
            death: { palette: CARD_PALETTES.death, explosion: 'curse' },
            moon: { palette: CARD_PALETTES.moon, explosion: 'moonburst' },
        },
    },

    windup: 0.18,
    recovery: 0.32,
    moveFactor: 0.7,
    area: { range: 1, arc: toRadians(60) },
    values,
    outlivesUser: true,
    canUse: (self) => countCards(self) > 0,
    changeSelf(self) {
        for (const card of CARDS) self.take(card);
    },
    async execute(ctx) {
        const { spacing, maxThrow, delay, stagger } = ctx.values;
        const { position, facing } = ctx.user;
        const distance = Math.hypot(ctx.aim.x - position.x, ctx.aim.y - position.y);
        const reach = Math.min(maxThrow, distance);
        const [ahead, aside] = [
            { x: Math.cos(facing), y: Math.sin(facing) },
            { x: -Math.sin(facing), y: Math.cos(facing) },
        ];
        const middle = { x: position.x + ahead.x * reach, y: position.y + ahead.y * reach };
        const hand = getHand(ctx);
        const layout = LAYOUTS[hand.length] ?? [];
        await Promise.all(
            hand.map((card, index) => {
                const [right, onwards] = (layout[index] ?? [0, 0]).map((part) => part * spacing);
                const spot = {
                    x: middle.x + aside.x * (right ?? 0) + ahead.x * (onwards ?? 0),
                    y: middle.y + aside.y * (right ?? 0) + ahead.y * (onwards ?? 0),
                };
                return play(ctx, card, spot, delay + index * stagger);
            }),
        );
    },
});
